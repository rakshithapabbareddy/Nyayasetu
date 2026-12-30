"""Medical Vulnerability & Certificate Verification Queue Routes.

Supports:
- Citizen fetching their own saved family members for Step 5 Affected Member dropdown
- Authorized Officer medical certificate verification queue & audit trail
- Strict statuses: NOT_SUBMITTED | PENDING_VERIFICATION | VERIFIED | REJECTED
- Certificates are NEVER marked VERIFIED automatically on submission/upload.
"""
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth.dependencies import can_officer_access_district, get_current_user, require_officer
from app.database.session import get_db
from app.models import (
    Application,
    AuthorizedHospital,
    CertificateVerificationLog,
    DocumentUpload,
    Family,
    FamilyMember,
    MedicalCondition,
    SyntheticMedicalCertificate,
    User,
)
from app.schemas.schemas import MedicalCertificateVerifyRequest
from app.services.audit import log_audit, notify_user
from app.services.nayana_service import assess_and_persist_family

router = APIRouter(prefix="/api", tags=["Medical Certificates & Family Members"])


def normalize_med_status(raw: Optional[str], has_cert_or_doc: bool = False) -> str:
    if not raw:
        return "PENDING_VERIFICATION" if has_cert_or_doc else "NOT_SUBMITTED"
    u = raw.strip().upper()
    if u in ("VERIFIED",):
        return "VERIFIED"
    if u in ("REJECTED", "MISMATCH", "INVALID", "EXPIRED"):
        return "REJECTED"
    if u in ("NOT_SUBMITTED",):
        return "NOT_SUBMITTED"
    if u in ("PENDING", "PENDING_VERIFICATION"):
        return "PENDING_VERIFICATION" if has_cert_or_doc else "PENDING_VERIFICATION"
    return "PENDING_VERIFICATION"


def _serialize_certificate(mc: MedicalCondition, db: Session) -> dict:
    fam = mc.family
    member = db.query(FamilyMember).filter(FamilyMember.id == mc.family_member_id).first() if mc.family_member_id else None
    hospital = db.query(AuthorizedHospital).filter(AuthorizedHospital.id == mc.hospital_id).first() if mc.hospital_id else None
    doc = None
    if mc.document_id:
        doc = db.query(DocumentUpload).filter(DocumentUpload.id == mc.document_id).first()
    if not doc and fam:
        doc = (
            db.query(DocumentUpload)
            .filter(
                DocumentUpload.family_id == fam.id,
                DocumentUpload.doc_type.in_(["medical_certificate", "medical_report", "prescription"]),
            )
            .order_by(DocumentUpload.uploaded_at.desc())
            .first()
        )

    has_submission = bool((mc.certificate_number and mc.certificate_number.strip()) or doc)
    norm_status = normalize_med_status(mc.verification_status, has_cert_or_doc=has_submission)

    return {
        "id": mc.id,
        "family_id": mc.family_id,
        "family_code": fam.family_code if fam else None,
        "applicant_name": (fam.head_name or (fam.citizen.full_name if fam and fam.citizen else None)) if fam else None,
        "person_id": fam.citizen.person_id if fam and fam.citizen else None,
        "mandal": fam.mandal if fam else None,
        "village": fam.village_or_town if fam else None,
        "family_member_id": mc.family_member_id,
        "affected_member_name": member.name if member else mc.member_name,
        "affected_member_relationship": member.relationship_to_head if member else None,
        "condition_name": mc.condition_name,
        "medical_details": mc.medical_details,
        "treatment_ongoing": mc.treatment_ongoing,
        "long_term_required": mc.long_term_required,
        "monthly_expense": mc.monthly_expense or 0.0,
        "hospital_id": mc.hospital_id,
        "hospital_name": hospital.name if hospital else (mc.hospital_name or "—"),
        "hospital_type": hospital.facility_type if hospital else None,
        "hospital_category": hospital.facility_category if hospital else None,
        "hospital_mandal": hospital.mandal if hospital else None,
        "hospital_location": mc.hospital_location or (hospital.location if hospital else None),
        "is_authorized_govt_hospital": mc.is_authorized_govt_hospital,
        "certificate_number": mc.certificate_number,
        "issuing_authority": mc.issuing_authority or (hospital.authority if hospital else None),
        "document_id": doc.id if doc else None,
        "document_filename": doc.original_filename if doc else None,
        "document_mime_type": doc.mime_type if doc else None,
        "document_download_url": f"/api/documents/{doc.id}/download" if doc else None,
        "certificate_uploaded_at": (
            mc.certificate_uploaded_at.isoformat()
            if mc.certificate_uploaded_at
            else (doc.uploaded_at.isoformat() if doc and doc.uploaded_at else None)
        ),
        "verification_status": norm_status,
        "raw_status": mc.verification_status,
        "verified_by": mc.verified_by,
        "verified_at": mc.verified_at.isoformat() if mc.verified_at else None,
        "rejection_reason": mc.mismatch_reason,
    }


@router.get("/families/{family_id}/members")
def get_family_members(
    family_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Fetch saved family_members for Step 5 Affected Member dropdown (RBAC-protected)."""
    fam = db.query(Family).filter(Family.id == family_id).first()
    if not fam:
        raise HTTPException(status_code=404, detail="Family record not found.")
    if user.role == "citizen":
        if fam.citizen_id != user.citizen_profile.id:
            raise HTTPException(status_code=403, detail="Access denied to another family's members.")
    else:
        if not can_officer_access_district(user, fam.district):
            raise HTTPException(status_code=403, detail="Unauthorized district scope.")

    members = db.query(FamilyMember).filter(FamilyMember.family_id == fam.id).order_by(FamilyMember.id).all()
    return [
        {
            "id": m.id,
            "family_id": m.family_id,
            "name": m.name,
            "relationship_to_head": m.relationship_to_head,
            "age": m.age,
            "gender": m.gender,
            "is_dependent": m.is_dependent,
            "has_disability": m.has_disability,
            "employment_status": m.employment_status,
        }
        for m in members
    ]


@router.get("/medical/certificates")
def list_medical_certificates_queue(
    status: Optional[str] = Query(None),
    mandal: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    """Officer Medical Certificate Verification Queue."""
    q = db.query(MedicalCondition).join(Family).order_by(MedicalCondition.id.desc())
    if mandal and mandal != "ALL":
        q = q.filter(Family.mandal == mandal)

    items = [_serialize_certificate(mc, db) for mc in q.all()]
    if status and status != "ALL":
        items = [it for it in items if it["verification_status"] == status]
    if search and search.strip():
        needle = search.strip().lower()
        items = [
            it for it in items
            if needle in (it["applicant_name"] or "").lower()
            or needle in (it["affected_member_name"] or "").lower()
            or needle in (it["family_code"] or "").lower()
            or needle in (it["certificate_number"] or "").lower()
            or needle in (it["hospital_name"] or "").lower()
            or needle in (it["condition_name"] or "").lower()
        ]
    return {
        "total": len(items),
        "counts": {
            "NOT_SUBMITTED": sum(1 for i in items if i["verification_status"] == "NOT_SUBMITTED"),
            "PENDING_VERIFICATION": sum(1 for i in items if i["verification_status"] == "PENDING_VERIFICATION"),
            "VERIFIED": sum(1 for i in items if i["verification_status"] == "VERIFIED"),
            "REJECTED": sum(1 for i in items if i["verification_status"] == "REJECTED"),
        },
        "certificates": items,
    }


@router.put("/medical/certificates/{mc_id}/verify")
def verify_medical_certificate(
    mc_id: int,
    payload: MedicalCertificateVerifyRequest,
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    """Authorized officer approves or rejects a medical certificate with audit trail."""
    mc = db.query(MedicalCondition).filter(MedicalCondition.id == mc_id).first()
    if not mc:
        raise HTTPException(status_code=404, detail="Medical certificate record not found.")
    if not can_officer_access_district(user, mc.family.district):
        raise HTTPException(status_code=403, detail="Unauthorized district scope.")

    if payload.status == "REJECTED" and len(payload.remarks.strip()) < 4:
        raise HTTPException(status_code=400, detail="Please enter a rejection reason (min 4 characters).")

    prev_status = normalize_med_status(mc.verification_status, has_cert_or_doc=bool(mc.certificate_number or mc.document_id))
    now = datetime.now(timezone.utc)

    mc.verification_status = payload.status
    mc.verified_by = user.employee_profile.id
    mc.verified_at = now
    mc.mismatch_reason = payload.remarks.strip() if payload.status == "REJECTED" else None

    if mc.document_id:
        doc = db.query(DocumentUpload).filter(DocumentUpload.id == mc.document_id).first()
        if doc:
            doc.verification_status = "verified" if payload.status == "VERIFIED" else ("mismatch" if payload.status == "REJECTED" else "pending")
            doc.mismatch_reason = mc.mismatch_reason
            doc.verified_by = user.employee_profile.id
            doc.verified_at = now

    db.add(
        CertificateVerificationLog(
            medical_condition_id=mc.id,
            family_id=mc.family_id,
            certificate_number=mc.certificate_number,
            previous_status=prev_status,
            new_status=payload.status,
            officer_id=user.employee_profile.id,
            officer_identifier=user.employee_profile.employee_id,
            remarks=payload.remarks.strip(),
        )
    )

    notify_user(
        db,
        mc.family.citizen.user_id,
        f"Medical Certificate {payload.status.replace('_', ' ').title()}",
        (
            f"Medical certificate {mc.certificate_number or '(unnumbered)'} for {mc.member_name} ({mc.condition_name}) "
            f"was updated to {payload.status}. Remarks: {payload.remarks.strip()}"
        ),
        category="status",
        link="/citizen/applications",
    )
    log_audit(
        db,
        action=f"MEDICAL_CERTIFICATE_{payload.status}",
        entity_type="medical_certificate",
        entity_id=mc.certificate_number or str(mc.id),
        details={
            "family_code": mc.family.family_code,
            "member_name": mc.member_name,
            "previous_status": prev_status,
            "new_status": payload.status,
            "remarks": payload.remarks.strip(),
        },
        actor=user,
    )
    db.commit()
    db.refresh(mc)
    return _serialize_certificate(mc, db)


@router.get("/medical/certificates/{mc_id}/logs")
def get_medical_certificate_logs(
    mc_id: int,
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    logs = (
        db.query(CertificateVerificationLog)
        .filter(CertificateVerificationLog.medical_condition_id == mc_id)
        .order_by(CertificateVerificationLog.created_at.desc())
        .all()
    )
    return [
        {
            "id": l.id,
            "certificate_number": l.certificate_number,
            "previous_status": l.previous_status,
            "new_status": l.new_status,
            "officer_identifier": l.officer_identifier,
            "remarks": l.remarks,
            "created_at": l.created_at.isoformat() if l.created_at else None,
        }
        for l in logs
    ]


# =========================================================================
# DEMO DATABASE VERIFICATION — MEDICAL CERTIFICATE NUMBER-BASED MATCHING
# Clearly labelled Synthetic Demo Data (NOT a live government registry API)
# =========================================================================

class CertNumberCheckRequest(BaseModel):
    certificate_number: Optional[str] = ""
    applicant_name: Optional[str] = ""


class DemoCertOfficerActionRequest(BaseModel):
    action: str = Field(..., pattern="^(Verify|Mark Mismatch|Request Clarification|Reject)$")
    remarks: str = Field("", max_length=1000)


def _match_cert_in_demo_db(db: Session, cert_number: Optional[str], applicant_name: Optional[str]) -> dict:
    num = (cert_number or "").strip().upper()
    if not num:
        return {
            "matching_result": "Not Submitted",
            "found": False,
            "name_matched": False,
            "demo_label": "Demo Database Verification (Synthetic Demo Data)",
            "record": None,
        }
    rec = (
        db.query(SyntheticMedicalCertificate)
        .filter(func.upper(SyntheticMedicalCertificate.certificate_number) == num)
        .first()
    )
    if not rec:
        return {
            "matching_result": "Certificate Number Not Found",
            "found": False,
            "name_matched": False,
            "demo_label": "Demo Database Verification (Synthetic Demo Data)",
            "record": None,
        }
    a_name = (applicant_name or "").strip().lower()
    p_name = (rec.patient_name or "").strip().lower()
    name_ok = bool(a_name and p_name and (a_name == p_name or a_name in p_name or p_name in a_name))
    return {
        "matching_result": "Matched – Awaiting Officer Approval" if name_ok else "Mismatch",
        "found": True,
        "name_matched": name_ok,
        "demo_label": "Demo Database Verification (Synthetic Demo Data)",
        "record": {
            "certificate_number": rec.certificate_number,
            "patient_name": rec.patient_name,
            "hospital_name": rec.hospital_name,
            "doctor_name": rec.doctor_name,
            "issue_date": rec.issue_date,
            "certificate_type": rec.certificate_type,
            "medical_documentation_category": rec.medical_documentation_category,
            "record_status": rec.record_status,
            "is_synthetic_demo": True,
        },
    }


def _display_cert_status(raw_status: Optional[str], match_res: str) -> str:
    s = (raw_status or "").strip()
    su = s.upper()
    if su == "VERIFIED":
        return "Verified"
    if su in ("REJECTED",):
        return "Rejected"
    if su in ("MISMATCH",):
        return "Mismatch"
    if su in ("REQUIRES CLARIFICATION", "REQUIRES_CLARIFICATION"):
        return "Requires Clarification"
    if match_res == "Not Submitted":
        return "Not Submitted"
    if match_res == "Certificate Number Not Found":
        return "Certificate Number Not Found"
    if match_res == "Mismatch":
        return "Mismatch"
    if match_res == "Matched – Awaiting Officer Approval":
        return "Matched – Awaiting Officer Approval"
    return "Pending Verification"


@router.post("/medical/demo-verify-number")
def check_medical_certificate_number(
    payload: CertNumberCheckRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Automatically search the synthetic demo medical certificate DB and compare patient name.

    NOTE: A successful match NEVER auto-marks a certificate Verified; officer approval is mandatory.
    """
    return _match_cert_in_demo_db(db, payload.certificate_number, payload.applicant_name)


@router.get("/medical/demo-certificates/samples")
def list_demo_certificate_numbers(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """List fictional demo certificate numbers for testing matching/mismatching scenarios."""
    rows = db.query(SyntheticMedicalCertificate).order_by(SyntheticMedicalCertificate.certificate_number).limit(20).all()
    return {
        "demo_label": "Demo Database Verification — Fictional Synthetic Test Data",
        "records": [
            {
                "certificate_number": r.certificate_number,
                "patient_name": r.patient_name,
                "hospital_name": r.hospital_name,
                "record_status": r.record_status,
            }
            for r in rows
        ],
    }


@router.get("/medical/demo-certificates")
def list_demo_medical_verification_queue(
    status: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    """Officer Medical Certificate Number Verification Queue + Reports & Audit counts."""
    mcs = db.query(MedicalCondition).join(Family).order_by(MedicalCondition.id).all()
    items = []
    counts = {
        "total_submitted": 0,
        "matched": 0,
        "mismatched": 0,
        "not_found": 0,
        "pending_officer_approval": 0,
        "verified": 0,
        "rejected": 0,
        "requires_clarification": 0,
        "not_submitted": 0,
    }

    for mc in mcs:
        fam = mc.family
        if not can_officer_access_district(user, fam.district):
            continue
        app_rec = db.query(Application).filter(Application.family_id == fam.id).order_by(Application.id).first()
        applicant_name = fam.head_name or (fam.citizen.full_name if fam.citizen else mc.member_name)
        match_info = _match_cert_in_demo_db(db, mc.certificate_number, mc.member_name or applicant_name)
        final_status = _display_cert_status(mc.verification_status, match_info["matching_result"])
        rec = match_info["record"]

        # Summary counts across ALL records (before filtering)
        if mc.certificate_number and mc.certificate_number.strip():
            counts["total_submitted"] += 1
        if match_info["matching_result"] == "Matched – Awaiting Officer Approval":
            counts["matched"] += 1
        elif match_info["matching_result"] == "Mismatch":
            counts["mismatched"] += 1
        elif match_info["matching_result"] == "Certificate Number Not Found":
            counts["not_found"] += 1
        else:
            counts["not_submitted"] += 1

        if final_status == "Verified":
            counts["verified"] += 1
        elif final_status == "Rejected":
            counts["rejected"] += 1
        elif final_status == "Requires Clarification":
            counts["requires_clarification"] += 1
        elif final_status in ("Matched – Awaiting Officer Approval", "Pending Verification"):
            counts["pending_officer_approval"] += 1

        row = {
            "id": mc.id,
            "application_id": app_rec.application_code if app_rec else "—",
            "family_id": fam.id,
            "family_code": fam.family_code,
            "applicant_name": applicant_name,
            "affected_member_name": mc.member_name,
            "entered_certificate_number": mc.certificate_number or "",
            "database_matching_result": match_info["matching_result"],
            "registered_patient_name": rec["patient_name"] if rec else "—",
            "hospital_name": rec["hospital_name"] if rec else (mc.hospital_name or "—"),
            "doctor_name": rec["doctor_name"] if rec else "—",
            "issue_date": rec["issue_date"] if rec else "—",
            "certificate_type": rec["certificate_type"] if rec else "—",
            "medical_documentation_category": rec["medical_documentation_category"] if rec else mc.condition_name,
            "record_status": rec["record_status"] if rec else "—",
            "verification_status": final_status,
            "remarks": mc.mismatch_reason,
            "verified_at": mc.verified_at.isoformat() if mc.verified_at else None,
        }
        items.append(row)

    if status and status != "ALL":
        items = [r for r in items if r["verification_status"] == status]
    if search and search.strip():
        needle = search.strip().lower()
        items = [
            r for r in items
            if needle in r["application_id"].lower()
            or needle in r["family_code"].lower()
            or needle in r["applicant_name"].lower()
            or needle in r["entered_certificate_number"].lower()
            or needle in r["registered_patient_name"].lower()
            or needle in r["hospital_name"].lower()
        ]

    return {
        "demo_label": "Demo Database Verification — Synthetic Demo Data (NOT connected to a real government hospital or registry)",
        "counts": counts,
        "records": items,
    }


@router.put("/medical/demo-certificates/{mc_id}/action")
def officer_demo_certificate_action(
    mc_id: int,
    payload: DemoCertOfficerActionRequest,
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    """Officer decision: Verify | Mark Mismatch | Request Clarification | Reject with Reason.

    Recalculates NAYANA AI score & refreshes priority when relevant verified medical info changes.
    """
    mc = db.query(MedicalCondition).filter(MedicalCondition.id == mc_id).first()
    if not mc:
        raise HTTPException(status_code=404, detail="Medical certificate record not found.")
    fam = mc.family
    if not can_officer_access_district(user, fam.district):
        raise HTTPException(status_code=403, detail="Unauthorized district scope.")

    if payload.action == "Reject" and len(payload.remarks.strip()) < 3:
        raise HTTPException(status_code=400, detail="Please enter a rejection reason.")

    prev_status = mc.verification_status or "Not Submitted"
    status_map = {
        "Verify": "VERIFIED",
        "Mark Mismatch": "MISMATCH",
        "Request Clarification": "Requires Clarification",
        "Reject": "REJECTED",
    }
    new_status = status_map[payload.action]
    now = datetime.now(timezone.utc)

    mc.verification_status = new_status
    mc.verified_by = user.employee_profile.id
    mc.verified_at = now
    mc.mismatch_reason = payload.remarks.strip() if payload.remarks.strip() else None

    # Recalculate NAYANA AI vulnerability score & refresh priority (never infers diagnoses/severity!)
    new_assess = assess_and_persist_family(db, fam, verification_status=fam.verification_status)
    for app_rec in fam.applications:
        app_rec.ai_priority = new_assess.priority_tier

    db.add(
        CertificateVerificationLog(
            medical_condition_id=mc.id,
            family_id=fam.id,
            certificate_number=mc.certificate_number,
            previous_status=prev_status,
            new_status=new_status,
            officer_id=user.employee_profile.id,
            officer_identifier=user.employee_profile.employee_id,
            remarks=payload.remarks.strip() or f"Officer action: {payload.action}",
        )
    )
    notify_user(
        db,
        fam.citizen.user_id,
        f"Medical Certificate — {payload.action}",
        f"Certificate {mc.certificate_number or '(not submitted)'} status updated to {new_status} (Demo Database Verification). "
        + (f"Remarks: {payload.remarks.strip()}" if payload.remarks.strip() else ""),
        category="status",
        link="/citizen/applications",
    )
    log_audit(
        db,
        action=f"DEMO_MED_CERT_{payload.action.upper().replace(' ', '_')}",
        entity_type="medical_certificate",
        entity_id=mc.certificate_number or str(mc.id),
        details={
            "family_code": fam.family_code,
            "previous_status": prev_status,
            "new_status": new_status,
            "nayana_score": new_assess.total_score,
            "priority": new_assess.priority_tier,
            "remarks": payload.remarks.strip(),
        },
        actor=user,
    )
    db.commit()
    return {
        "id": mc.id,
        "verification_status": new_status,
        "nayana_score": new_assess.total_score,
        "priority_tier": new_assess.priority_tier,
    }

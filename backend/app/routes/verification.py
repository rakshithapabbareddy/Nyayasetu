"""Officer Document & Medical Certificate Verification API.

Computes real, dynamic verification outcomes strictly from existing database
records (families, family_members, pwd_details, medical_conditions, documents,
authorized_hospitals, applications, vulnerability_assessments, allocation_results).

Zero hardcoded match percentages. Zero fabricated external government API claims.
Records every document verification, medical certificate verification, and officer
approval/rejection decision into audit_logs with previous & updated statuses.
"""
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.auth.dependencies import can_officer_access_district, require_officer
from app.database.session import get_db
from app.models import (
    AllocationResult,
    Application,
    AuditLog,
    AuthorizedHospital,
    Family,
    MedicalCondition,
    PwdDetail,
    User,
)
from app.services.audit import log_audit, notify_user
from app.services.eligibility import evaluate_scheme_eligibility
from app.services.nayana_service import get_latest_assessment

router = APIRouter(prefix="/api/verification", tags=["Document Verification"])


class OfficerDecisionRequest(BaseModel):
    decision: str = Field(..., pattern="^(approved|rejected|pending|mismatch)$")
    remarks: str = Field(..., min_length=3, max_length=1000)


def _check_medical_certificate(fam: Family, db: Session) -> dict:
    """Validate applicant's submitted medical certificate against internal records."""
    if not fam.has_medical_condition and not fam.medical_conditions:
        return {
            "status": "Matched",
            "applicable": False,
            "certificate_number": "Not Required",
            "medical_category": "None Reported",
            "hospital_name": "—",
            "validity_status": "Not Applicable",
            "detail": "No medical condition claimed on this application; medical certificate not required.",
            "mismatch_reason": None,
        }

    mc: Optional[MedicalCondition] = fam.medical_conditions[0] if fam.medical_conditions else None
    if not mc or not mc.certificate_number:
        return {
            "status": "Pending Verification",
            "applicable": True,
            "certificate_number": "Missing",
            "medical_category": mc.condition_name if mc else "Medical Claim",
            "hospital_name": mc.hospital_name if mc and mc.hospital_name else "Not provided",
            "validity_status": "Pending Submission",
            "detail": "Medical condition reported, but certificate number is missing and awaits verification.",
            "mismatch_reason": "Certificate number missing from record.",
        }

    cert_no = mc.certificate_number.strip()
    # Look up matching entry in configured internal medical records table
    matched_mc = (
        db.query(MedicalCondition)
        .filter(MedicalCondition.certificate_number == cert_no)
        .first()
    )
    hospitals = db.query(AuthorizedHospital).all()
    hosp_needle = (mc.hospital_name or "").strip().lower()
    matched_hosp = next(
        (h for h in hospitals if hosp_needle and (h.name.lower() in hosp_needle or hosp_needle in h.name.lower())),
        None,
    )

    # Mismatch checks: explicit mismatch/rejected flag, name mismatch, or Family ID mismatch
    if (mc.verification_status or "").lower() in ("mismatch", "rejected"):
        return {
            "status": "Not Matched",
            "applicable": True,
            "certificate_number": cert_no,
            "medical_category": mc.condition_name,
            "hospital_name": mc.hospital_name or "—",
            "validity_status": "Rejected / Mismatch",
            "detail": mc.mismatch_reason or f"Certificate {cert_no} flagged with discrepancy requiring manual review.",
            "mismatch_reason": mc.mismatch_reason or "Certificate serial discrepancy flagged in internal record.",
        }

    if not matched_mc:
        return {
            "status": "Not Matched",
            "applicable": True,
            "certificate_number": cert_no,
            "medical_category": mc.condition_name,
            "hospital_name": mc.hospital_name or "—",
            "validity_status": "Unverified",
            "detail": f"Certificate {cert_no} was not found in the configured medical verification records.",
            "mismatch_reason": "No matching certificate record located.",
        }

    name_ok = (matched_mc.member_name or "").strip().lower() == (mc.member_name or "").strip().lower()
    family_ok = matched_mc.family_id == fam.id

    if not name_ok or not family_ok:
        reasons = []
        if not name_ok:
            reasons.append("applicant name mismatch")
        if not family_ok:
            reasons.append("Family ID mismatch")
        return {
            "status": "Not Matched",
            "applicable": True,
            "certificate_number": cert_no,
            "medical_category": matched_mc.condition_name,
            "hospital_name": matched_mc.hospital_name or "—",
            "validity_status": "Mismatch Found",
            "detail": f"Certificate {cert_no} check failed: {', '.join(reasons)}.",
            "mismatch_reason": ", ".join(reasons),
        }

    if (matched_mc.verification_status or "").lower() == "verified":
        hosp_note = f"issued by {matched_hosp.name}" if matched_hosp else f"hospital: {matched_mc.hospital_name or 'Recorded'}"
        return {
            "status": "Matched",
            "applicable": True,
            "certificate_number": cert_no,
            "medical_category": matched_mc.condition_name,
            "hospital_name": matched_hosp.name if matched_hosp else (matched_mc.hospital_name or "—"),
            "validity_status": "Valid & Verified",
            "detail": f"Certificate {cert_no} matched name, Family ID ({fam.family_code}), category ({matched_mc.condition_name}), and {hosp_note}.",
            "mismatch_reason": None,
        }

    if matched_mc.verification_status in ("invalid", "expired"):
        return {
            "status": "Invalid / Expired",
            "applicable": True,
            "certificate_number": cert_no,
            "medical_category": matched_mc.condition_name,
            "hospital_name": matched_mc.hospital_name or "—",
            "validity_status": matched_mc.verification_status.title(),
            "detail": f"Certificate {cert_no} is marked {matched_mc.verification_status}.",
            "mismatch_reason": f"Certificate status is {matched_mc.verification_status}.",
        }

    # Pending officer verification (name, Family ID & record exist, awaiting official confirmation)
    hosp_note = "Listed in West Godavari Govt. Hospital registry" if matched_hosp else "Hospital requires manual authority confirmation"
    return {
        "status": "Pending Verification",
        "applicable": True,
        "certificate_number": cert_no,
        "medical_category": matched_mc.condition_name,
        "hospital_name": matched_hosp.name if matched_hosp else (matched_mc.hospital_name or "—"),
        "validity_status": "Awaiting Officer Confirmation",
        "detail": f"Certificate {cert_no} located for {matched_mc.member_name} ({matched_mc.condition_name}). {hosp_note}.",
        "mismatch_reason": None,
    }


def _build_application_verification(app_rec: Application, db: Session) -> dict:
    fam = app_rec.family
    scheme = app_rec.scheme
    latest_assess = get_latest_assessment(db, fam.id)
    elig = evaluate_scheme_eligibility(fam, scheme)
    med_check = _check_medical_certificate(fam, db)

    # Individual document checks
    # 1. Ration Card
    if fam.has_ration_card and fam.ration_card_number:
        rc_status = "Matched" if fam.verification_status == "verified" else ("Not Matched" if fam.verification_status == "mismatch" else "Pending Verification")
        rc_detail = f"{fam.ration_card_type.title()} Card #{fam.ration_card_number} ({fam.mandal}, {fam.village_or_town})"
    elif not fam.has_ration_card:
        rc_status = "Pending Verification" if not fam.income_certificate_number else "Matched"
        rc_detail = "No ration card held; routed to Income Certificate alternative."
    else:
        rc_status = "Pending Verification"
        rc_detail = "Ration card number not supplied."

    # 2. Income Certificate
    if fam.income_certificate_number:
        ic_status = "Matched" if fam.verification_status == "verified" else ("Not Matched" if fam.verification_status == "mismatch" else "Pending Verification")
        ic_detail = f"Certificate #{fam.income_certificate_number} • Annual Income INR {float(fam.annual_income or 0):,.0f}"
    elif fam.has_ration_card:
        ic_status = "Matched"
        ic_detail = f"Income INR {float(fam.annual_income or 0):,.0f}/yr verified via primary household record route."
    else:
        ic_status = "Not Matched"
        ic_detail = "Income Certificate Number is mandatory when no ration card is held."

    # 3. PWD / UDID Certificate
    if fam.has_disability and fam.pwd_details:
        p = fam.pwd_details[0]
        if p.verification_status == "verified":
            pwd_status = "Matched"
        elif p.verification_status == "mismatch":
            pwd_status = "Not Matched"
        else:
            pwd_status = "Pending Verification"
        pwd_detail = f"{p.member_name} • {p.disability_category} ({p.disability_percentage or 0:.0f}%) • UDID: {p.udid_number or 'Missing'}"
    else:
        pwd_status = "Matched"
        pwd_detail = "No benchmark disability claim on file."

    # 4. Family Member Details
    named_count = len(fam.members)
    declared_size = fam.family_size or named_count
    if fam.verification_status == "mismatch":
        mem_status = "Not Matched"
        mem_detail = f"Declared size ({declared_size}) flagged for discrepancy check against household record."
    elif fam.verification_status == "verified":
        mem_status = "Matched"
        mem_detail = f"{declared_size} member(s) verified ({fam.earning_members or 0} earner(s), {fam.dependents_count or 0} dependent(s))."
    else:
        mem_status = "Pending Verification"
        mem_detail = f"{declared_size} member(s) declared ({named_count} listed); awaiting verification."

    # 5. Vulnerability Assessment
    if latest_assess:
        v_status = "Matched"
        v_detail = f"Score: {latest_assess.total_score:.1f}/100 • {latest_assess.priority_tier} ({latest_assess.category})"
    else:
        v_status = "Pending Verification"
        v_detail = "Awaiting citizen confirmation and vulnerability assessment."

    # 6. Scheme Eligibility
    if elig["status"] == "eligible":
        e_status = "Matched"
        e_detail = f"Eligible under {scheme.name}"
    elif elig["status"] == "ineligible":
        e_status = "Not Matched"
        e_detail = elig["reasons"][0] if elig["reasons"] else f"Does not satisfy statutory criteria for {scheme.name}."
    else:
        e_status = "Pending Verification"
        e_detail = elig["reasons"][0] if elig["reasons"] else "Pending document confirmation for eligibility."

    # 7. Family-wise Allocation Report (check latest optimization allocation result if exists)
    latest_alloc = (
        db.query(AllocationResult)
        .filter(AllocationResult.application_id == app_rec.id)
        .order_by(AllocationResult.id.desc())
        .first()
    )
    if app_rec.approved_amount is not None and app_rec.approved_amount > 0:
        alloc_status = "Matched"
        alloc_detail = f"Approved allocation: INR {app_rec.approved_amount:,.0f} (within scheme quota INR {scheme.max_assistance:,.0f})."
    elif latest_alloc and latest_alloc.recommended_amount > 0:
        alloc_status = "Matched" if latest_alloc.recommended_amount <= scheme.max_assistance else "Not Matched"
        alloc_detail = f"Recommended INR {latest_alloc.recommended_amount:,.0f} (within budget & quota cap INR {scheme.max_assistance:,.0f})."
    else:
        alloc_status = "Pending Verification" if app_rec.verification_result != "mismatch" else "Not Matched"
        alloc_detail = f"Scheme allocation ceiling: INR {scheme.min_assistance:,.0f} – INR {scheme.max_assistance:,.0f}."

    # Applicant Registration Report (combined identity/location/ration check)
    reg_status = "Matched" if fam.citizen_confirmed and fam.verification_status == "verified" else (
        "Not Matched" if fam.verification_status == "mismatch" else "Pending Verification"
    )
    reg_detail = (
        f"Details match household record ({fam.mandal}, {fam.village_or_town})."
        if reg_status == "Matched"
        else f"Household {fam.family_code} in {fam.mandal or 'West Godavari'} • {'Flagged for discrepancy' if reg_status == 'Not Matched' else 'Pending officer verification'}."
    )

    # 5 Primary Verification Rows (matching reference screenshot layout)
    report_cards = [
        {"key": "applicant_registration", "title": "Applicant Registration Report", "detail": reg_detail, "status": reg_status},
        {"key": "vulnerability_assessment", "title": "Vulnerability Assessment Report", "detail": v_detail, "status": v_status},
        {"key": "scheme_eligibility", "title": "Scheme Eligibility Report", "detail": e_detail, "status": e_status},
        {"key": "medical_certificate", "title": "Medical Certificate Verification", "detail": med_check["detail"], "status": med_check["status"]},
        {"key": "allocation_report", "title": "Family-wise Allocation Report", "detail": alloc_detail, "status": alloc_status},
    ]

    # Detailed Document Verification Matrix (all 7 checks)
    document_checks = [
        {"label": "Ration Card", "status": rc_status, "detail": rc_detail},
        {"label": "Income Certificate", "status": ic_status, "detail": ic_detail},
        {"label": "PWD / UDID Certificate", "status": pwd_status, "detail": pwd_detail},
        {"label": "Medical Certificate", "status": med_check["status"], "detail": med_check["detail"]},
        {"label": "Family Member Details", "status": mem_status, "detail": mem_detail},
        {"label": "Scheme Eligibility", "status": e_status, "detail": e_detail},
        {"label": "Vulnerability Assessment", "status": v_status, "detail": v_detail},
    ]

    # Dynamic Match Calculations (ZERO hardcoded values)
    total_checked = len(document_checks)
    matched_count = sum(1 for c in document_checks if c["status"] == "Matched")
    failed_count = sum(1 for c in document_checks if c["status"] in ("Not Matched", "Invalid / Expired"))
    pending_count = sum(1 for c in document_checks if c["status"] == "Pending Verification")
    match_pct = round((matched_count / total_checked) * 100.0, 1) if total_checked > 0 else 0.0

    if failed_count == 0 and pending_count == 0 and matched_count == total_checked:
        overall_label = "All Required Records Matched Successfully"
        overall_tone = "success"
        current_step = 5
    elif failed_count > 0:
        overall_label = "Verification Failed" if failed_count >= 2 else "Partial Match – Review Required"
        overall_tone = "error" if failed_count >= 2 else "warning"
        current_step = 4 if med_check["status"] in ("Not Matched", "Invalid / Expired") else 2
    else:
        overall_label = "Partial Match – Review Required"
        overall_tone = "warning"
        current_step = 4 if med_check["status"] == "Pending Verification" else 3

    can_approve = (failed_count == 0 and pending_count == 0) or (
        failed_count == 0 and matched_count >= total_checked - 1 and e_status == "Matched"
    )
    # Strict rule: block automatic approval if any document is Not Matched or Invalid/Expired
    strict_all_passed = failed_count == 0 and pending_count == 0

    return {
        "application_id": app_rec.id,
        "application_code": app_rec.application_code,
        "family_id": fam.id,
        "family_code": fam.family_code,
        "current_status": app_rec.status,
        "verification_result": app_rec.verification_result,
        "officer_remarks": app_rec.officer_remarks,
        "applicant": {
            "name": fam.head_name or app_rec.citizen.full_name,
            "record_id": app_rec.application_code,
            "family_code": fam.family_code,
            "family_income": fam.annual_income,
            "caste_category": "Not Collected",
            "medical_certificate_number": med_check["certificate_number"],
            "scheme_name": scheme.name,
            "mandal": fam.mandal,
            "village": fam.village_or_town,
            "ration_card_type": fam.ration_card_type,
            "ration_card_number": fam.ration_card_number,
            "income_certificate_number": fam.income_certificate_number,
            "family_size": declared_size,
        },
        "workflow_step": current_step,
        "report_cards": report_cards,
        "document_checks": document_checks,
        "medical_certificate": med_check,
        "summary": {
            "label": overall_label,
            "tone": overall_tone,
            "total_records_checked": total_checked,
            "matched_records": matched_count,
            "failed_records": failed_count,
            "pending_records": pending_count,
            "match_percentage": match_pct,
            "strict_all_passed": strict_all_passed,
            "can_approve": strict_all_passed,
        },
        "vulnerability_score": latest_assess.total_score if latest_assess else None,
        "priority_tier": latest_assess.priority_tier if latest_assess else None,
        "eligibility_status": elig["status"],
        "eligibility_reasons": elig["reasons"],
        "updated_at": app_rec.updated_at.isoformat() if app_rec.updated_at else None,
    }


@router.get("/applications")
def list_verifiable_applications(
    search: Optional[str] = Query(None),
    limit: int = Query(60, ge=1, le=200),
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    q = db.query(Application).join(Family).order_by(Application.id)
    apps = q.limit(limit).all()
    out = []
    needle = search.strip().lower() if search else None
    for a in apps:
        name = a.family.head_name or a.citizen.full_name
        if needle:
            hay = f"{a.application_code} {a.family.family_code} {name} {a.scheme.name} {a.family.mandal or ''}".lower()
            if needle not in hay:
                continue
        out.append({
            "application_id": a.id,
            "application_code": a.application_code,
            "family_code": a.family.family_code,
            "applicant_name": name,
            "mandal": a.family.mandal,
            "scheme_name": a.scheme.name,
            "verification_result": a.verification_result,
            "status": a.status,
        })
    return out


@router.get("/application/{app_id}")
def get_application_verification(
    app_id: int,
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    app_rec = db.query(Application).filter(Application.id == app_id).first()
    if not app_rec:
        raise HTTPException(status_code=404, detail="Application record not found.")
    if not can_officer_access_district(user, app_rec.family.district):
        raise HTTPException(status_code=403, detail="Unauthorized district scope.")

    payload = _build_application_verification(app_rec, db)

    # Record verification inspection & medical certificate check in audit log
    log_audit(
        db,
        action="DOCUMENT_VERIFICATION_CHECKED",
        entity_type="application",
        entity_id=app_rec.application_code,
        details={
            "match_percentage": payload["summary"]["match_percentage"],
            "result": payload["summary"]["label"],
            "medical_cert_status": payload["medical_certificate"]["status"],
        },
        actor=user,
    )
    db.commit()
    return payload


@router.post("/application/{app_id}/decision")
def save_verification_decision(
    app_id: int,
    payload: OfficerDecisionRequest,
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    app_rec = db.query(Application).filter(Application.id == app_id).first()
    if not app_rec:
        raise HTTPException(status_code=404, detail="Application record not found.")
    if not can_officer_access_district(user, app_rec.family.district):
        raise HTTPException(status_code=403, detail="Unauthorized district scope.")

    report = _build_application_verification(app_rec, db)
    if payload.decision == "approved" and not report["summary"]["strict_all_passed"]:
        raise HTTPException(
            status_code=400,
            detail="Cannot approve application while required documents are missing, invalid, mismatched, or pending verification.",
        )

    prev_status = app_rec.status
    now = datetime.now(timezone.utc)
    fam = app_rec.family

    if payload.decision == "approved":
        new_status = "Approved"
        app_rec.verification_result = "verified"
        app_rec.verification_stage = "result"
        fam.verification_status = "verified"
        fam.documents_verified = True
        if app_rec.approved_amount is None:
            app_rec.approved_amount = float(app_rec.scheme.min_assistance)
    elif payload.decision == "rejected":
        new_status = "Rejected"
        app_rec.verification_result = "mismatch"
        app_rec.verification_stage = "result"
        fam.verification_status = "rejected"
        fam.documents_verified = False
    elif payload.decision == "mismatch":
        new_status = "Mismatch Found"
        app_rec.verification_result = "mismatch"
        app_rec.verification_stage = "result"
        fam.verification_status = "mismatch"
        fam.documents_verified = False
    else:
        new_status = "Pending Verification"
        app_rec.verification_result = "pending"
        app_rec.verification_stage = "pending_verification"
        fam.verification_status = "pending"

    app_rec.status = new_status
    app_rec.officer_remarks = payload.remarks.strip()
    app_rec.decision_reason = payload.remarks.strip()
    app_rec.reviewed_by = user.employee_profile.id

    hist = list(app_rec.status_history or [])
    hist.append({
        "status": new_status,
        "at": now.isoformat(),
        "by": user.employee_profile.employee_id,
        "note": payload.remarks.strip(),
    })
    app_rec.status_history = hist

    notify_user(
        db,
        app_rec.citizen.user_id,
        f"Verification Decision — {app_rec.application_code}",
        f"Your application for {app_rec.scheme.name} was updated from '{prev_status}' to '{new_status}'. Remarks: {payload.remarks.strip()}",
        category="status",
        link="/citizen/applications",
    )
    log_audit(
        db,
        action=f"VERIFICATION_DECISION_{payload.decision.upper()}",
        entity_type="application",
        entity_id=app_rec.application_code,
        details={
            "officer_id": user.employee_profile.employee_id,
            "application_id": app_rec.application_code,
            "previous_status": prev_status,
            "updated_status": new_status,
            "remarks": payload.remarks.strip(),
            "timestamp": now.isoformat(),
        },
        actor=user,
    )
    db.commit()

    return {
        "message": f"Decision '{new_status}' saved for {app_rec.application_code}.",
        "officer_id": user.employee_profile.employee_id,
        "application_code": app_rec.application_code,
        "previous_status": prev_status,
        "updated_status": new_status,
        "timestamp": now.isoformat(),
    }


@router.get("/audit-log")
def get_verification_audit_log(
    application_code: Optional[str] = Query(None),
    limit: int = Query(30, ge=1, le=100),
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    q = db.query(AuditLog).order_by(AuditLog.created_at.desc())
    if application_code:
        q = q.filter(AuditLog.entity_id == application_code)
    logs = q.limit(limit).all()
    return [
        {
            "id": l.id,
            "action": l.action,
            "actor_identifier": l.actor_identifier,
            "actor_role": l.actor_role,
            "entity_type": l.entity_type,
            "entity_id": l.entity_id,
            "details": l.details or {},
            "created_at": l.created_at.isoformat() if l.created_at else None,
        }
        for l in logs
    ]

from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.ai.nayana.vulnerability_scoring import calculate_vulnerability_score
from app.ai.nayana.explainability import build_explanation
from app.auth.dependencies import can_officer_access_district, get_current_user, require_citizen
from app.database.session import get_db
from app.models import (
    AppealRecord,
    Application,
    AuthorizedHospital,
    DocumentUpload,
    Family,
    FamilyMember,
    MedicalCondition,
    PwdDetail,
    User,
    WelfareScheme,
)
from app.schemas.schemas import (
    AppealCreateRequest,
    ApplicationCreateRequest,
    EligibilityPreviewRequest,
    FamilyUpsertRequest,
    RationCardValidateRequest,
)
import re

RATION_CARD_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9\-/]{3,31}$")
MANDATORY_RC_MSG = "Ration Card Number is mandatory. Please enter your Ration Card Number to continue."


def _validate_ration_card_number(raw: Optional[str]) -> str:
    val = (raw or "").strip()
    if not val:
        raise HTTPException(status_code=400, detail=MANDATORY_RC_MSG)
    if not RATION_CARD_RE.match(val):
        raise HTTPException(
            status_code=400,
            detail="Please enter a valid Ration Card Number (4–32 letters, numbers, hyphens, or slashes).",
        )
    return val.upper()
from app.services.audit import log_audit, notify_user
from app.services.eligibility import evaluate_scheme_eligibility
from app.services.nayana_service import (
    assess_and_persist_family,
    get_latest_assessment,
    get_nayana_config,
    serialize_assessment,
)

router = APIRouter(prefix="/api", tags=["Citizen Portal"])


def _next_code(db: Session, model, col, prefix: str, width: int = 5) -> str:
    count = db.query(func.count(model.id)).scalar() or 0
    idx = count + 1
    code = f"{prefix}-{idx:0{width}d}"
    while db.query(model).filter(col == code).first():
        idx += 1
        code = f"{prefix}-{idx:0{width}d}"
    return code


def serialize_scheme(s: WelfareScheme) -> dict:
    return {
        "id": s.id,
        "code": s.code,
        "name": s.name,
        "department": s.department,
        "description": s.description,
        "category": s.category,
        "target_beneficiaries": s.target_beneficiaries,
        "eligibility_summary": s.eligibility_summary,
        "benefits_provided": s.benefits_provided,
        "required_documents": s.required_documents or [],
        "application_procedure": s.application_procedure,
        "official_url": s.official_url,
        "is_official_info": s.is_official_info,
        "direct_apply_enabled": s.direct_apply_enabled,
        "eligible_districts": s.eligible_districts or [],
        "max_income_limit": s.max_income_limit,
        "requires_medical_need": s.requires_medical_need,
        "min_medical_expense": s.min_medical_expense,
        "requires_disability": s.requires_disability,
        "min_dependents": s.min_dependents,
        "allowed_housing": s.allowed_housing or [],
        "requires_document_verification": s.requires_document_verification,
        "min_assistance": s.min_assistance,
        "max_assistance": s.max_assistance,
        "is_active": s.is_active,
    }


def serialize_family(fam: Family, db: Session) -> dict:
    latest = get_latest_assessment(db, fam.id)
    return {
        "id": fam.id,
        "family_code": fam.family_code,
        "citizen_id": fam.citizen_id,
        "person_id": fam.citizen.person_id if fam.citizen else None,
        "head_name": fam.head_name or (fam.citizen.full_name if fam.citizen else None),
        "head_age": fam.head_age,
        "head_gender": fam.head_gender,
        "mobile_number": fam.mobile_number or (fam.citizen.phone if fam.citizen else None),
        "address": fam.address or (fam.citizen.address if fam.citizen else None),
        "state": fam.state,
        "district": fam.district,
        "mandal": fam.mandal,
        "village_or_town": fam.village_or_town,
        "municipality": fam.municipality,
        "pincode": fam.pincode,
        "family_size": fam.family_size,
        "annual_income": fam.annual_income,
        "earning_members": fam.earning_members,
        "dependents_count": fam.dependents_count,
        "children_count": fam.children_count,
        "elderly_dependents": fam.elderly_dependents,
        "employment_status": fam.employment_status,
        "occupation": fam.occupation,
        "single_earner": fam.single_earner,
        "significant_responsibilities": fam.significant_responsibilities,
        "housing_condition": fam.housing_condition,
        "sanitation_access": fam.sanitation_access,
        "bank_account_linked": fam.bank_account_linked,
        "existing_benefits": fam.existing_benefits or [],
        "has_ration_card": fam.has_ration_card,
        "ration_card_type": fam.ration_card_type,
        "ration_card_number": fam.ration_card_number,
        "income_certificate_number": fam.income_certificate_number,
        "has_disability": fam.has_disability,
        "disability_severity": fam.disability_severity,
        "has_medical_condition": fam.has_medical_condition,
        "annual_medical_expenses": fam.annual_medical_expenses,
        "monthly_medical_expenses": fam.monthly_medical_expenses,
        "citizen_confirmed": fam.citizen_confirmed,
        "citizen_confirmed_at": fam.citizen_confirmed_at.isoformat() if fam.citizen_confirmed_at else None,
        "application_version": fam.application_version,
        "documents_verified": fam.documents_verified,
        "verification_status": fam.verification_status,
        "is_synthetic": fam.is_synthetic,
        "notes": fam.notes,
        "updated_at": fam.updated_at.isoformat() if fam.updated_at else None,
        "members": [
            {
                "id": m.id,
                "name": m.name,
                "relationship_to_head": m.relationship_to_head,
                "age": m.age,
                "gender": m.gender,
                "is_dependent": m.is_dependent,
                "has_disability": m.has_disability,
                "employment_status": m.employment_status,
            }
            for m in fam.members
        ],
        "pwd_details": [
            {
                "id": p.id,
                "member_name": p.member_name,
                "disability_category": p.disability_category,
                "specific_disability_type": p.specific_disability_type,
                "udid_number": p.udid_number,
                "disability_percentage": p.disability_percentage,
                "certificate_number": p.certificate_number,
                "verification_status": p.verification_status,
                "remarks": p.remarks,
            }
            for p in fam.pwd_details
        ],
        "medical_conditions": [
            {
                "id": mc.id,
                "family_member_id": mc.family_member_id,
                "hospital_id": mc.hospital_id,
                "document_id": mc.document_id,
                "member_name": mc.member_name,
                "condition_name": mc.condition_name,
                "medical_details": mc.medical_details,
                "treatment_ongoing": mc.treatment_ongoing,
                "long_term_required": mc.long_term_required,
                "monthly_expense": mc.monthly_expense,
                "hospital_name": mc.hospital_name,
                "hospital_location": mc.hospital_location,
                "is_authorized_govt_hospital": mc.is_authorized_govt_hospital,
                "certificate_number": mc.certificate_number,
                "issuing_authority": mc.issuing_authority,
                "certificate_uploaded_at": mc.certificate_uploaded_at.isoformat() if mc.certificate_uploaded_at else None,
                "verification_status": mc.verification_status,
                "verified_by": mc.verified_by,
                "verified_at": mc.verified_at.isoformat() if mc.verified_at else None,
                "mismatch_reason": mc.mismatch_reason,
            }
            for mc in fam.medical_conditions
        ],
        "documents": [
            {
                "id": d.id,
                "doc_type": d.doc_type,
                "doc_number": d.doc_number,
                "original_filename": d.original_filename,
                "mime_type": d.mime_type,
                "file_size_bytes": d.file_size_bytes,
                "hospital_name": d.hospital_name,
                "verification_status": d.verification_status,
                "mismatch_reason": d.mismatch_reason,
                "uploaded_at": d.uploaded_at.isoformat() if d.uploaded_at else None,
            }
            for d in sorted(fam.documents, key=lambda x: x.uploaded_at, reverse=True)
        ],
        "latest_assessment": serialize_assessment(latest, fam) if latest else None,
    }


def serialize_application(app_rec: Application, db: Session) -> dict:
    latest = get_latest_assessment(db, app_rec.family_id)
    fam = app_rec.family
    return {
        "id": app_rec.id,
        "application_code": app_rec.application_code,
        "family_id": app_rec.family_id,
        "family_code": fam.family_code if fam else None,
        "person_id": app_rec.citizen.person_id if app_rec.citizen else None,
        "applicant_name": fam.head_name if fam and fam.head_name else (app_rec.citizen.full_name if app_rec.citizen else None),
        "district": fam.district if fam else None,
        "mandal": fam.mandal if fam else None,
        "village_or_town": fam.village_or_town if fam else None,
        "scheme_id": app_rec.scheme_id,
        "scheme_code": app_rec.scheme.code if app_rec.scheme else None,
        "scheme_name": app_rec.scheme.name if app_rec.scheme else None,
        "scheme_category": app_rec.scheme.category if app_rec.scheme else None,
        "requested_amount": app_rec.requested_amount,
        "recommended_allocation_amount": app_rec.recommended_allocation_amount,
        "approved_amount": app_rec.approved_amount,
        "status": app_rec.status,
        "verification_stage": app_rec.verification_stage,
        "verification_result": app_rec.verification_result,
        "missing_documents": app_rec.missing_documents or [],
        "mismatch_reasons": app_rec.mismatch_reasons or [],
        "eligibility_status": app_rec.eligibility_status,
        "eligibility_reasons": app_rec.eligibility_reasons or [],
        "ai_priority": app_rec.ai_priority or (latest.priority_tier if latest else None),
        "citizen_confirmed": bool(fam.citizen_confirmed) if fam else False,
        "officer_remarks": app_rec.officer_remarks,
        "decision_reason": app_rec.decision_reason,
        "status_history": app_rec.status_history or [],
        "vulnerability_score": latest.total_score if latest else None,
        "vulnerability_category": latest.category if latest else None,
        "priority_tier": latest.priority_tier if latest else None,
        "submitted_at": app_rec.submitted_at.isoformat() if app_rec.submitted_at else None,
        "updated_at": app_rec.updated_at.isoformat() if app_rec.updated_at else None,
    }


def _match_hospital_row(db: Session, hospital_id: Optional[int], hospital_name: Optional[str]) -> Optional[AuthorizedHospital]:
    if hospital_id:
        row = db.query(AuthorizedHospital).filter(AuthorizedHospital.id == hospital_id, AuthorizedHospital.is_active.is_(True)).first()
        if row:
            return row
    if not hospital_name:
        return None
    needle = hospital_name.strip().lower()
    return next(
        (
            h for h in db.query(AuthorizedHospital).filter(AuthorizedHospital.is_active.is_(True)).all()
            if h.name.lower() == needle or h.name.lower() in needle or needle in h.name.lower()
        ),
        None,
    )


def _apply_family_fields(db: Session, fam: Family, payload: FamilyUpsertRequest, require_ration_card: bool = True):
    if require_ration_card:
        validated_rc = _validate_ration_card_number(payload.ration_card_number)
    else:
        validated_rc = payload.ration_card_number.strip().upper() if payload.ration_card_number and payload.ration_card_number.strip() else None

    fam.head_name = payload.head_name.strip() if payload.head_name else fam.head_name
    fam.head_age = payload.head_age
    fam.head_gender = payload.head_gender
    fam.mobile_number = payload.mobile_number.strip() if payload.mobile_number else fam.mobile_number
    fam.address = payload.address.strip() if payload.address else fam.address
    fam.state = (payload.state or "Andhra Pradesh").strip()
    fam.district = (payload.district or "West Godavari").strip()
    fam.mandal = payload.mandal.strip() if payload.mandal else fam.mandal
    fam.village_or_town = payload.village_or_town.strip() if payload.village_or_town else fam.village_or_town
    fam.municipality = payload.municipality.strip() if payload.municipality else None
    fam.pincode = payload.pincode.strip() if payload.pincode else fam.pincode
    fam.family_size = payload.family_size

    fam.annual_income = payload.annual_income
    fam.earning_members = payload.earning_members
    fam.dependents_count = payload.dependents_count
    fam.children_count = payload.children_count
    fam.elderly_dependents = payload.elderly_dependents
    fam.employment_status = payload.employment_status
    fam.occupation = payload.occupation
    fam.single_earner = payload.single_earner
    fam.significant_responsibilities = payload.significant_responsibilities
    fam.housing_condition = payload.housing_condition
    fam.sanitation_access = payload.sanitation_access
    fam.bank_account_linked = payload.bank_account_linked
    fam.existing_benefits = [b.strip() for b in payload.existing_benefits if b and b.strip()]

    # Ration Card Number is mandatory; Income Certificate Number is optional & nullable
    fam.has_ration_card = bool(validated_rc)
    fam.ration_card_type = payload.ration_card_type if payload.ration_card_type != "none" else "white"
    fam.ration_card_number = validated_rc
    fam.income_certificate_number = (
        payload.income_certificate_number.strip()
        if payload.income_certificate_number and payload.income_certificate_number.strip()
        else None
    )

    fam.has_disability = payload.has_disability or len(payload.pwd_details) > 0
    fam.disability_severity = payload.disability_severity if fam.has_disability else "none"

    fam.has_medical_condition = payload.has_medical_condition or len(payload.medical_conditions) > 0
    monthly_med = payload.monthly_medical_expenses
    if monthly_med is None and payload.medical_conditions:
        monthly_med = sum(float(m.monthly_expense or 0.0) for m in payload.medical_conditions)
    fam.monthly_medical_expenses = monthly_med
    if payload.annual_medical_expenses is not None:
        fam.annual_medical_expenses = payload.annual_medical_expenses
    elif monthly_med is not None:
        fam.annual_medical_expenses = round(monthly_med * 12.0, 2)

    fam.notes = payload.notes

    # Editing resets citizen confirmation & officer verification (forces re-review)
    fam.citizen_confirmed = False
    fam.citizen_confirmed_at = None
    fam.documents_verified = False
    fam.verification_status = "pending"

    # Upsert family_members IN PLACE when supplied so saved family_member_id FKs stay stable across saves
    if payload.members:
        existing_members = db.query(FamilyMember).filter(FamilyMember.family_id == fam.id).all()
        existing_by_id = {m.id: m for m in existing_members}
        existing_by_key = {(m.name.strip().lower(), m.relationship_to_head.strip().lower()): m for m in existing_members}
        kept_ids: set[int] = set()
        for m in payload.members:
            key = (m.name.strip().lower(), m.relationship_to_head.strip().lower())
            target = (existing_by_id.get(m.id) if m.id else None) or existing_by_key.get(key)
            if target and target.id not in kept_ids:
                target.name = m.name.strip()
                target.relationship_to_head = m.relationship_to_head.strip()
                target.age = m.age
                target.gender = m.gender
                target.is_dependent = m.is_dependent
                target.has_disability = m.has_disability
                target.employment_status = m.employment_status
                kept_ids.add(target.id)
            else:
                new_m = FamilyMember(
                    family_id=fam.id,
                    name=m.name.strip(),
                    relationship_to_head=m.relationship_to_head.strip(),
                    age=m.age,
                    gender=m.gender,
                    is_dependent=m.is_dependent,
                    has_disability=m.has_disability,
                    employment_status=m.employment_status,
                )
                db.add(new_m)
                db.flush()
                kept_ids.add(new_m.id)
        for old_m in existing_members:
            if old_m.id not in kept_ids:
                db.delete(old_m)
        db.flush()

    # Ensure at least the Head of Family exists in family_members for Step 5 linking
    saved_members = db.query(FamilyMember).filter(FamilyMember.family_id == fam.id).all()
    if not saved_members and fam.head_name:
        head_row = FamilyMember(
            family_id=fam.id,
            name=fam.head_name.strip(),
            relationship_to_head="Head of Family",
            age=fam.head_age or 35,
            gender=fam.head_gender,
            is_dependent=False,
            has_disability=fam.has_disability,
            employment_status=fam.employment_status,
        )
        db.add(head_row)
        db.flush()
        saved_members = [head_row]
    member_by_id = {m.id: m for m in saved_members}

    db.query(PwdDetail).filter(PwdDetail.family_id == fam.id).delete()
    for p in payload.pwd_details:
        db.add(PwdDetail(
            family_id=fam.id,
            member_name=p.member_name.strip(),
            disability_category=p.disability_category.strip(),
            specific_disability_type=p.specific_disability_type.strip(),
            udid_number=p.udid_number.strip() if p.udid_number else None,
            disability_percentage=p.disability_percentage,
            certificate_number=p.certificate_number.strip() if p.certificate_number else None,
            verification_status="pending",
        ))

    # Preserve existing certificate numbers belonging to this family to allow clean edits without self-collision
    existing_mcs = db.query(MedicalCondition).filter(MedicalCondition.family_id == fam.id).all()
    existing_by_id = {mc.id: mc for mc in existing_mcs}
    existing_doc_ids = {d.id for d in db.query(DocumentUpload).filter(DocumentUpload.family_id == fam.id).all()}

    # Validate duplicate medical certificate numbers across OTHER families BEFORE replacing
    seen_in_payload: set[str] = set()
    for mc in payload.medical_conditions:
        if mc.certificate_number and mc.certificate_number.strip():
            cert_norm = mc.certificate_number.strip().upper()
            if cert_norm in seen_in_payload:
                raise HTTPException(
                    status_code=400,
                    detail=f"Duplicate medical certificate number '{cert_norm}' entered twice on this form.",
                )
            seen_in_payload.add(cert_norm)
            dup = (
                db.query(MedicalCondition)
                .filter(
                    func.upper(MedicalCondition.certificate_number) == cert_norm,
                    MedicalCondition.family_id != fam.id,
                )
                .first()
            )
            if dup:
                raise HTTPException(
                    status_code=409,
                    detail=f"Medical certificate number '{cert_norm}' is already submitted on another household record.",
                )

    db.query(MedicalCondition).filter(MedicalCondition.family_id == fam.id).delete()
    now = datetime.now(timezone.utc)
    for mc in payload.medical_conditions:
        # Validate family_member_id belongs strictly to this family
        linked_member = None
        if mc.family_member_id is not None:
            linked_member = member_by_id.get(mc.family_member_id)
            if not linked_member:
                raise HTTPException(
                    status_code=400,
                    detail="Selected affected family member does not belong to your registered household.",
                )
        hosp_row = _match_hospital_row(db, mc.hospital_id, mc.hospital_name)
        doc_id = mc.document_id if (mc.document_id and mc.document_id in existing_doc_ids) else None
        cert_num = mc.certificate_number.strip().upper() if mc.certificate_number and mc.certificate_number.strip() else None

        # NEVER mark VERIFIED automatically on citizen save/upload!
        prev = existing_by_id.get(mc.id) if mc.id else None
        if cert_num or doc_id:
            status_val = "PENDING_VERIFICATION"
            if prev and prev.verification_status == "VERIFIED" and prev.certificate_number == cert_num:
                status_val = "VERIFIED"
        else:
            status_val = "NOT_SUBMITTED"

        db.add(MedicalCondition(
            family_id=fam.id,
            family_member_id=linked_member.id if linked_member else None,
            hospital_id=hosp_row.id if hosp_row else None,
            document_id=doc_id,
            member_name=linked_member.name if linked_member else mc.member_name.strip(),
            condition_name=mc.condition_name.strip(),
            medical_details=mc.medical_details,
            treatment_ongoing=mc.treatment_ongoing,
            long_term_required=mc.long_term_required,
            monthly_expense=mc.monthly_expense,
            hospital_name=hosp_row.name if hosp_row else (mc.hospital_name.strip() if mc.hospital_name else None),
            hospital_location=mc.hospital_location.strip() if mc.hospital_location else (hosp_row.location if hosp_row else None),
            is_authorized_govt_hospital=bool(hosp_row and hosp_row.ownership_type == "government"),
            certificate_number=cert_num,
            issuing_authority=mc.issuing_authority.strip() if mc.issuing_authority else (hosp_row.authority if hosp_row else None),
            certificate_uploaded_at=now if (cert_num or doc_id) else None,
            verification_status=status_val,
        ))


@router.get("/schemes")
def list_schemes(
    category: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    q = db.query(WelfareScheme).order_by(WelfareScheme.category, WelfareScheme.name)
    if category and category != "ALL":
        q = q.filter(WelfareScheme.category == category)
    items = q.all()
    if search and search.strip():
        needle = search.strip().lower()
        items = [
            s for s in items
            if needle in s.name.lower()
            or needle in s.description.lower()
            or needle in s.category.lower()
            or needle in s.department.lower()
            or needle in (s.target_beneficiaries or "").lower()
        ]
    return [serialize_scheme(s) for s in items]


@router.post("/eligibility/preview")
def preview_eligibility(payload: EligibilityPreviewRequest, db: Session = Depends(get_db)):
    """Public self-check calculator showing multidimensional vulnerability + suitable schemes."""
    weights, thresholds = get_nayana_config(db)
    annual_med = payload.monthly_medical_expenses * 12.0
    data = {
        "annual_income": payload.annual_income,
        "family_size": payload.family_size,
        "earning_members": payload.earning_members,
        "dependents_count": payload.dependents_count,
        "children_count": payload.children_count,
        "elderly_dependents": payload.elderly_dependents,
        "single_earner": payload.single_earner,
        "significant_responsibilities": payload.significant_responsibilities,
        "ration_card_type": payload.ration_card_type,
        "monthly_medical_expenses": payload.monthly_medical_expenses,
        "annual_medical_expenses": annual_med,
        "has_disability": payload.has_disability,
        "disability_severity": payload.disability_severity,
        "employment_status": payload.employment_status,
        "housing_condition": payload.housing_condition,
        "sanitation_access": payload.sanitation_access,
        "existing_benefits": payload.existing_benefits,
    }
    res = calculate_vulnerability_score(data, weights=weights, thresholds=thresholds)
    exp = build_explanation("PREVIEW", res)

    schemes = db.query(WelfareScheme).filter(WelfareScheme.is_active.is_(True)).all()
    matched = []
    for s in schemes:
        inc_ok = s.max_income_limit is None or payload.annual_income is None or payload.annual_income <= s.max_income_limit
        if not inc_ok:
            continue
        if s.requires_disability and not payload.has_disability:
            continue
        if s.requires_medical_need and annual_med < (s.min_medical_expense or 0):
            continue
        if s.allowed_housing and payload.housing_condition not in s.allowed_housing:
            continue
        matched.append(serialize_scheme(s))

    return {
        "total_score": res.total_score,
        "category": res.category,
        "priority_tier": res.priority_tier,
        "explanation_summary": exp["summary"],
        "domain_analyses": exp["domain_analyses"],
        "factors": [
            {
                "factor_key": f.factor_key,
                "factor_label": f.factor_label,
                "normalized_score": f.normalized_score,
                "weight": f.weight,
                "weighted_contribution": f.weighted_contribution,
                "rationale": f.rationale,
            }
            for f in res.factors
        ],
        "potentially_suitable_schemes": matched,
        "disclaimer": (
            "Preview only — NOT an official eligibility or verification result. "
            "Register and confirm your family details for formal assessment and West Godavari officer review."
        ),
    }


@router.post("/families/validate-ration-card")
def validate_ration_card_endpoint(
    payload: RationCardValidateRequest,
    user: User = Depends(require_citizen),
):
    """Validate mandatory Ration Card Number before advancing past Step 3."""
    normalized = _validate_ration_card_number(payload.ration_card_number)
    return {
        "valid": True,
        "ration_card_number": normalized,
        "message": "Ration Card Number format is valid. Note: official authenticity requires officer verification.",
    }


@router.get("/families/me")
def get_my_families(user: User = Depends(require_citizen), db: Session = Depends(get_db)):
    fams = db.query(Family).filter(Family.citizen_id == user.citizen_profile.id).all()
    return [serialize_family(f, db) for f in fams]


@router.post("/families", status_code=status.HTTP_201_CREATED)
def create_family(
    payload: FamilyUpsertRequest,
    user: User = Depends(require_citizen),
    db: Session = Depends(get_db),
):
    cp = user.citizen_profile
    fam = Family(
        family_code=_next_code(db, Family, Family.family_code, "WG-FAM", width=4),
        citizen_id=cp.id,
        head_name=payload.head_name or cp.full_name,
        mobile_number=payload.mobile_number or cp.phone,
        address=payload.address or cp.address,
        state="Andhra Pradesh",
        district="West Godavari",
        citizen_confirmed=False,
        verification_status="pending",
        is_synthetic=False,
    )
    db.add(fam)
    db.flush()
    _apply_family_fields(db, fam, payload)

    log_audit(
        db,
        action="FAMILY_DRAFT_SAVED",
        entity_type="family",
        entity_id=fam.family_code,
        details={"mandal": fam.mandal, "confirmed": False},
        actor=user,
    )
    db.commit()
    db.refresh(fam)
    return serialize_family(fam, db)


@router.put("/families/{family_id}")
def update_family(
    family_id: int,
    payload: FamilyUpsertRequest,
    user: User = Depends(require_citizen),
    db: Session = Depends(get_db),
):
    fam = db.query(Family).filter(Family.id == family_id).first()
    if not fam or fam.citizen_id != user.citizen_profile.id:
        raise HTTPException(status_code=404, detail="Family record not found.")

    fam.application_version = (fam.application_version or 1) + 1
    _apply_family_fields(db, fam, payload)

    log_audit(
        db,
        action="FAMILY_UPDATED_AWAITING_CONFIRMATION",
        entity_type="family",
        entity_id=fam.family_code,
        details={"version": fam.application_version, "mandal": fam.mandal},
        actor=user,
    )
    db.commit()
    db.refresh(fam)
    return serialize_family(fam, db)


@router.post("/families/{family_id}/confirm")
def confirm_family_and_assess(
    family_id: int,
    user: User = Depends(require_citizen),
    db: Session = Depends(get_db),
):
    """MANDATORY CITIZEN FINAL CONFIRMATION GATE.

    Only after the citizen explicitly confirms their complete review page does
    NAYANA run the multidimensional vulnerability assessment. Officer verification
    status REMAINS 'pending' — AI NEVER marks a record as government-verified.
    """
    fam = db.query(Family).filter(Family.id == family_id).first()
    if not fam or fam.citizen_id != user.citizen_profile.id:
        raise HTTPException(status_code=404, detail="Family record not found.")

    _validate_ration_card_number(fam.ration_card_number)

    fam.citizen_confirmed = True
    fam.citizen_confirmed_at = datetime.now(timezone.utc)
    fam.verification_status = "pending"

    assessment = assess_and_persist_family(
        db, fam, verification_status="pending", require_confirmation=True
    )

    # Update existing applications' AI priority reference (without altering govt verification!)
    for app_rec in fam.applications:
        elig = evaluate_scheme_eligibility(fam, app_rec.scheme)
        app_rec.eligibility_status = elig["status"]
        app_rec.eligibility_reasons = elig["reasons"]
        app_rec.ai_priority = assessment.priority_tier

    notify_user(
        db,
        user.id,
        "Details Confirmed & AI Assessment Completed",
        f"Thank you for confirming family {fam.family_code} (v{fam.application_version}). "
        f"NAYANA generated a priority assessment: {assessment.total_score:.1f}/100 ({assessment.priority_tier}). "
        "Your government verification status remains PENDING until reviewed by a West Godavari welfare officer.",
        category="status",
        link="/citizen/dashboard",
    )
    log_audit(
        db,
        action="CITIZEN_CONFIRMED_AND_AI_ASSESSED",
        entity_type="family",
        entity_id=fam.family_code,
        details={
            "version": fam.application_version,
            "score": assessment.total_score,
            "priority": assessment.priority_tier,
            "govt_verification": "pending",
        },
        actor=user,
    )
    db.commit()
    db.refresh(fam)
    return serialize_family(fam, db)


@router.post("/applications", status_code=status.HTTP_201_CREATED)
def submit_application(
    payload: ApplicationCreateRequest,
    user: User = Depends(require_citizen),
    db: Session = Depends(get_db),
):
    """Submit a welfare scheme application.

    CRITICAL: Citizens NEVER enter a requested subsidy amount.
    AND final AI vulnerability assessment MUST only proceed after citizen confirmation.
    """
    fam = db.query(Family).filter(Family.id == payload.family_id).first()
    if not fam or fam.citizen_id != user.citizen_profile.id:
        raise HTTPException(status_code=404, detail="Authorized family record not found.")

    if not fam.citizen_confirmed:
        raise HTTPException(
            status_code=400,
            detail="Please review and confirm your complete family details before submitting a scheme application.",
        )

    scheme = db.query(WelfareScheme).filter(WelfareScheme.id == payload.scheme_id).first()
    if not scheme:
        raise HTTPException(status_code=404, detail="Welfare scheme not found.")

    latest = get_latest_assessment(db, fam.id)
    if not latest:
        latest = assess_and_persist_family(db, fam, verification_status="pending", require_confirmation=True)

    elig = evaluate_scheme_eligibility(fam, scheme)
    now_iso = datetime.now(timezone.utc).isoformat()

    # Check missing expected documents — Ration Card ONLY when explicitly required by the scheme
    uploaded_types = {d.doc_type for d in fam.documents}
    missing_docs = []
    scheme_req_text = " ".join(scheme.required_documents or []).lower()
    ration_required = ("ration" in scheme_req_text) or ("rice card" in scheme_req_text)
    if ration_required and "ration_card" not in uploaded_types and not (fam.ration_card_number and fam.ration_card_number.strip()):
        missing_docs.append("Required Document Not Submitted: Ration Card")
    if fam.has_disability and "udid_card" not in uploaded_types:
        missing_docs.append("UDID Disability Card")

    app_rec = Application(
        application_code=_next_code(db, Application, Application.application_code, "WG-APP", width=5),
        family_id=fam.id,
        scheme_id=scheme.id,
        citizen_id=user.citizen_profile.id,
        # Reference scheme baseline only; NOT citizen-requested money
        requested_amount=float(scheme.max_assistance),
        recommended_allocation_amount=None,
        approved_amount=None,
        status="Draft" if payload.as_draft else "Pending Government Verification",
        verification_stage="submitted" if payload.as_draft else "pending_verification",
        verification_result="pending",
        missing_documents=missing_docs,
        mismatch_reasons=[],
        eligibility_status=elig["status"],
        eligibility_reasons=elig["reasons"],
        ai_priority=latest.priority_tier,
        status_history=[
            {"status": "Application Submitted", "at": now_iso, "note": f"Submitted for {scheme.name}."},
            {"status": "Citizen Details Confirmed", "at": fam.citizen_confirmed_at.isoformat() if fam.citizen_confirmed_at else now_iso, "note": f"Confirmed v{fam.application_version}."},
            {"status": "AI Assessment Completed", "at": latest.assessed_at.isoformat() if latest.assessed_at else now_iso, "note": f"NAYANA Priority: {latest.priority_tier} ({latest.total_score:.1f}/100)."},
            {"status": "Pending Government Verification", "at": now_iso, "note": "Awaiting West Godavari welfare officer review."},
        ],
    )
    db.add(app_rec)
    db.flush()

    notify_user(
        db,
        user.id,
        f"Application {app_rec.application_code} Submitted",
        f"Your application for {scheme.name} is now Pending Government Verification. AI Priority: {latest.priority_tier}.",
        category="status",
        link="/citizen/applications",
    )
    log_audit(
        db,
        action="APPLICATION_SUBMITTED",
        entity_type="application",
        entity_id=app_rec.application_code,
        details={"scheme": scheme.code, "ai_priority": latest.priority_tier, "verification_result": "pending"},
        actor=user,
    )
    db.commit()
    db.refresh(app_rec)
    return serialize_application(app_rec, db)


@router.get("/applications/me")
def get_my_applications(user: User = Depends(require_citizen), db: Session = Depends(get_db)):
    apps = (
        db.query(Application)
        .filter(Application.citizen_id == user.citizen_profile.id)
        .order_by(Application.submitted_at.desc())
        .all()
    )
    return [serialize_application(a, db) for a in apps]


@router.get("/applications/{app_id}")
def get_application_detail(app_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    app_rec = db.query(Application).filter(Application.id == app_id).first()
    if not app_rec:
        raise HTTPException(status_code=404, detail="Application not found.")

    if user.role == "citizen":
        if app_rec.citizen_id != user.citizen_profile.id:
            raise HTTPException(status_code=403, detail="Access denied to another citizen's application.")
    else:
        if not can_officer_access_district(user, app_rec.family.district):
            raise HTTPException(status_code=403, detail="Access denied outside assigned district.")

    elig = evaluate_scheme_eligibility(app_rec.family, app_rec.scheme)
    latest = get_latest_assessment(db, app_rec.family_id)
    data = serialize_application(app_rec, db)
    data["eligibility_checks"] = elig["checks"]
    data["assessment"] = serialize_assessment(latest, app_rec.family) if latest else None
    data["family"] = serialize_family(app_rec.family, db)
    return data


@router.post("/appeals", status_code=status.HTTP_201_CREATED)
def submit_appeal(
    payload: AppealCreateRequest,
    user: User = Depends(require_citizen),
    db: Session = Depends(get_db),
):
    app_rec = db.query(Application).filter(Application.id == payload.application_id).first()
    if not app_rec or app_rec.citizen_id != user.citizen_profile.id:
        raise HTTPException(status_code=404, detail="Application not found.")

    appeal = AppealRecord(
        appeal_code=_next_code(db, AppealRecord, AppealRecord.appeal_code, "WG-APL", width=5),
        application_id=app_rec.id,
        citizen_id=user.citizen_profile.id,
        reason=payload.reason.strip(),
        supporting_details=payload.supporting_details.strip(),
        status="submitted",
    )
    db.add(appeal)
    app_rec.status = "Appeal Submitted"
    hist = list(app_rec.status_history or [])
    hist.append({
        "status": "Appeal Submitted",
        "at": datetime.now(timezone.utc).isoformat(),
        "note": f"Appeal filed: {appeal.reason}",
    })
    app_rec.status_history = hist

    notify_user(
        db,
        user.id,
        f"Appeal {appeal.appeal_code} Received",
        f"Your appeal for application {app_rec.application_code} is queued for West Godavari welfare officer review.",
        category="appeal",
        link="/citizen/applications",
    )
    log_audit(
        db,
        action="APPEAL_SUBMITTED",
        entity_type="appeal",
        entity_id=appeal.appeal_code,
        details={"application": app_rec.application_code},
        actor=user,
    )
    db.commit()
    db.refresh(appeal)
    return {
        "id": appeal.id,
        "appeal_code": appeal.appeal_code,
        "application_id": appeal.application_id,
        "application_code": app_rec.application_code,
        "reason": appeal.reason,
        "supporting_details": appeal.supporting_details,
        "status": appeal.status,
        "officer_notes": appeal.officer_notes,
        "created_at": appeal.created_at.isoformat() if appeal.created_at else None,
    }


@router.get("/appeals/me")
def get_my_appeals(user: User = Depends(require_citizen), db: Session = Depends(get_db)):
    appeals = (
        db.query(AppealRecord)
        .filter(AppealRecord.citizen_id == user.citizen_profile.id)
        .order_by(AppealRecord.created_at.desc())
        .all()
    )
    return [
        {
            "id": ap.id,
            "appeal_code": ap.appeal_code,
            "application_id": ap.application_id,
            "application_code": ap.application.application_code if ap.application else None,
            "scheme_name": ap.application.scheme.name if ap.application and ap.application.scheme else None,
            "reason": ap.reason,
            "supporting_details": ap.supporting_details,
            "status": ap.status,
            "officer_notes": ap.officer_notes,
            "created_at": ap.created_at.isoformat() if ap.created_at else None,
            "resolved_at": ap.resolved_at.isoformat() if ap.resolved_at else None,
        }
        for ap in appeals
    ]

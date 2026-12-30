from datetime import datetime, timedelta, timezone
import re
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.dependencies import get_current_user, require_admin
from app.core.security import (
    create_access_token,
    generate_reset_token,
    hash_password,
    hash_reset_token,
    verify_password,
)
from app.data.west_godavari import ANDHRA_PRADESH_DISTRICTS, DISTRICT_NAME, STATE_NAME, SUPPORTED_STATES
from app.database.session import get_db
from app.models import CitizenProfile, GovernmentEmployee, User, WestGodavariLocation
from app.schemas.schemas import (
    CitizenLoginRequest,
    CitizenRegisterRequest,
    CreateOfficerRequest,
    ForgotPasswordRequest,
    LanguageUpdateRequest,
    OfficerLoginRequest,
    ProfileUpdateRequest,
    ResetPasswordRequest,
)
from app.services.audit import log_audit, notify_user

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def _next_person_id(db: Session) -> str:
    year = datetime.now(timezone.utc).year
    count = db.query(func.count(CitizenProfile.id)).scalar() or 0
    candidate = f"PER-{year}-{count + 1:05d}"
    idx = count + 1
    while db.query(CitizenProfile).filter(CitizenProfile.person_id == candidate).first():
        idx += 1
        candidate = f"PER-{year}-{idx:05d}"
    return candidate


def _next_employee_id(db: Session, district: str) -> str:
    prefix = "".join(ch for ch in district.upper() if ch.isalpha())[:3] or "GOV"
    count = db.query(func.count(GovernmentEmployee.id)).scalar() or 0
    idx = count + 1
    candidate = f"EMP-{prefix}-{idx:03d}"
    while db.query(GovernmentEmployee).filter(GovernmentEmployee.employee_id == candidate).first():
        idx += 1
        candidate = f"EMP-{prefix}-{idx:03d}"
    return candidate


def _serialize_user(user: User) -> dict:
    data = {
        "id": user.id,
        "email": user.email,
        "role": user.role,
        "is_active": user.is_active,
        "preferred_language": getattr(user, "preferred_language", "en") or "en",
        "created_at": user.created_at.isoformat() if user.created_at else None,
    }
    if user.citizen_profile:
        cp = user.citizen_profile
        data.update({
            "person_id": cp.person_id,
            "full_name": cp.full_name,
            "date_of_birth": cp.date_of_birth.isoformat() if cp.date_of_birth else None,
            "phone": cp.phone,
            "address": cp.address,
            "district": cp.district,
            "state": cp.state,
            "mandal": cp.mandal,
            "village_or_town": cp.village_or_town,
            "pincode": cp.pincode,
        })
    if user.employee_profile:
        ep = user.employee_profile
        data.update({
            "employee_id": ep.employee_id,
            "full_name": ep.full_name,
            "designation": ep.designation,
            "department": ep.department,
            "district": ep.district,
            "state": ep.state,
            "access_level": ep.access_level,
        })
    return data


def _normalize_phone_digits(phone: str) -> str:
    digits = re.sub(r"\D", "", phone or "")
    return digits[-10:] if len(digits) >= 10 else digits


@router.post("/citizen/register", status_code=status.HTTP_201_CREATED)
def register_citizen(payload: CitizenRegisterRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    phone = payload.phone.strip()
    phone_norm = _normalize_phone_digits(phone)

    if len(phone_norm) < 7:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter a valid mobile number.",
        )

    if db.query(User).filter(func.lower(User.email) == email).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    existing_phones = db.query(CitizenProfile.phone).all()
    if any(_normalize_phone_digits(p[0]) == phone_norm for p in existing_phones if p[0]):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this mobile number is already registered.",
        )

    # Validate cascading location selection against real reference data
    state_val = (payload.state or STATE_NAME).strip()
    valid_state = next((s["name"] for s in SUPPORTED_STATES if s["name"].lower() == state_val.lower()), None)
    if not valid_state:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Selected state '{state_val}' is not supported.",
        )

    district_val = (payload.district or DISTRICT_NAME).strip()
    valid_dist = next((d for d in ANDHRA_PRADESH_DISTRICTS if d.lower() == district_val.lower()), None)
    if not valid_dist:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Selected district '{district_val}' does not belong to {valid_state}.",
        )

    mandal_val = payload.mandal.strip() if payload.mandal and payload.mandal.strip() else None
    village_val = payload.village_or_town.strip() if payload.village_or_town and payload.village_or_town.strip() else None
    pincode_val = payload.pincode.strip() if payload.pincode and payload.pincode.strip() else None

    if valid_dist == DISTRICT_NAME and mandal_val:
        loc_row = db.query(WestGodavariLocation).filter(WestGodavariLocation.mandal.ilike(mandal_val)).first()
        if not loc_row:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Selected mandal '{mandal_val}' is not valid for {valid_dist} District.",
            )
        mandal_val = loc_row.mandal
        if village_val:
            matched_village = next((v for v in (loc_row.villages or []) if v.lower() == village_val.lower()), None)
            if not matched_village:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Selected village/town '{village_val}' does not belong to {mandal_val} Mandal.",
                )
            village_val = matched_village
        if not pincode_val and loc_row.pincode:
            pincode_val = loc_row.pincode
    elif valid_dist != DISTRICT_NAME and (mandal_val or village_val):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Mandal/village datasets for {valid_dist} District are not yet loaded. Please select West Godavari District.",
        )

    try:
        user = User(
            email=email,
            password_hash=hash_password(payload.password),
            role="citizen",
            is_active=True,
        )
        db.add(user)
        db.flush()

        person_id = _next_person_id(db)
        profile = CitizenProfile(
            user_id=user.id,
            person_id=person_id,
            full_name=payload.full_name.strip(),
            date_of_birth=payload.date_of_birth,
            phone=phone,
            address=payload.address.strip(),
            district=valid_dist,
            state=valid_state,
            mandal=mandal_val,
            village_or_town=village_val,
            pincode=pincode_val,
        )
        db.add(profile)
        db.flush()

        notify_user(
            db,
            user.id,
            "Welcome to NYAYASETU",
            f"Your citizen account has been created with unique Person ID {person_id}. "
            "Next step: register your family profile to receive a transparent NAYANA vulnerability assessment.",
            category="system",
            link="/citizen/family",
        )
        log_audit(
            db,
            action="CITIZEN_REGISTERED",
            entity_type="citizen_profile",
            entity_id=person_id,
            details={"district": profile.district, "state": profile.state, "mandal": profile.mandal, "village": profile.village_or_town},
            actor=user,
        )
        db.commit()
        db.refresh(user)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with these registration details already exists.",
        )

    token = create_access_token(
        subject=str(user.id), role="citizen", identifier=person_id, district=profile.district
    )
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user)}


@router.post("/citizen/login")
def login_citizen(payload: CitizenLoginRequest, db: Session = Depends(get_db)):
    ident = payload.identifier.strip()
    user = db.query(User).filter(User.email == ident.lower(), User.role == "citizen").first()
    if not user:
        cp = db.query(CitizenProfile).filter(CitizenProfile.person_id == ident.upper()).first()
        if cp:
            user = db.query(User).filter(User.id == cp.user_id, User.role == "citizen").first()

    if not user or not verify_password(payload.password, user.password_hash):
        log_audit(db, action="CITIZEN_LOGIN_FAILED", entity_type="auth", entity_id=ident[:32], details={})
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email/Person ID or password.",
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is deactivated.")

    cp = user.citizen_profile
    token = create_access_token(
        subject=str(user.id), role="citizen", identifier=cp.person_id, district=cp.district
    )
    log_audit(db, action="CITIZEN_LOGIN_SUCCESS", entity_type="auth", entity_id=cp.person_id, actor=user)
    db.commit()
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user)}


@router.post("/officer/login")
def login_officer(payload: OfficerLoginRequest, db: Session = Depends(get_db)):
    emp_id = payload.employee_id.strip().upper()
    emp = db.query(GovernmentEmployee).filter(GovernmentEmployee.employee_id == emp_id).first()
    user = emp.user if emp else None

    if not user or user.role not in ("officer", "admin") or not verify_password(payload.password, user.password_hash):
        log_audit(db, action="OFFICER_LOGIN_FAILED", entity_type="auth", entity_id=emp_id[:32], details={})
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Employee ID or password. Government accounts are provisioned by administrators only.",
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Employee account is inactive.")

    token = create_access_token(
        subject=str(user.id), role=user.role, identifier=emp.employee_id, district=emp.district
    )
    log_audit(db, action="OFFICER_LOGIN_SUCCESS", entity_type="auth", entity_id=emp.employee_id, actor=user)
    db.commit()
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user)}


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.strip().lower(), User.role == "citizen").first()
    if not user:
        # Avoid account enumeration
        return {
            "message": "If an account exists for that email, a password recovery token has been issued.",
            "dev_reset_token": None,
        }
    raw_token, token_hash = generate_reset_token()
    user.reset_token_hash = token_hash
    user.reset_token_expires_at = datetime.now(timezone.utc) + timedelta(minutes=30)
    log_audit(db, action="PASSWORD_RESET_REQUESTED", entity_type="auth", entity_id=str(user.id), actor=user)
    db.commit()
    return {
        "message": "Password recovery token generated (valid for 30 minutes). In production this is sent via email/SMS.",
        "dev_reset_token": raw_token,
    }


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    token_hash = hash_reset_token(payload.token.strip())
    user = db.query(User).filter(User.reset_token_hash == token_hash).first()
    if not user or not user.reset_token_expires_at:
        raise HTTPException(status_code=400, detail="Invalid or expired reset token.")
    exp = user.reset_token_expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Reset token has expired.")

    user.password_hash = hash_password(payload.new_password)
    user.reset_token_hash = None
    user.reset_token_expires_at = None
    log_audit(db, action="PASSWORD_RESET_COMPLETED", entity_type="auth", entity_id=str(user.id), actor=user)
    db.commit()
    return {"message": "Password updated successfully. You may now log in."}


@router.get("/me")
def get_me(user: User = Depends(get_current_user)):
    return _serialize_user(user)


@router.put("/profile")
def update_profile(
    payload: ProfileUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.citizen_profile:
        cp = user.citizen_profile
        if payload.full_name is not None:
            cp.full_name = payload.full_name.strip()
        if payload.phone is not None:
            cp.phone = payload.phone.strip()
        if payload.address is not None:
            cp.address = payload.address.strip()
        if payload.date_of_birth is not None:
            cp.date_of_birth = payload.date_of_birth
        if payload.mandal is not None:
            cp.mandal = payload.mandal.strip()
        if payload.village_or_town is not None:
            cp.village_or_town = payload.village_or_town.strip()
        if payload.pincode is not None:
            cp.pincode = payload.pincode.strip()
    elif user.employee_profile:
        if payload.full_name is not None:
            user.employee_profile.full_name = payload.full_name.strip()
    if payload.preferred_language is not None:
        user.preferred_language = payload.preferred_language
    log_audit(db, action="PROFILE_UPDATED", entity_type="user", entity_id=str(user.id), actor=user)
    db.commit()
    db.refresh(user)
    return _serialize_user(user)


@router.put("/language")
def update_language_preference(
    payload: LanguageUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Persist logged-in user's Telugu / English / Auto language preference."""
    user.preferred_language = payload.language
    db.commit()
    return {"preferred_language": user.preferred_language}


@router.post("/officers", status_code=status.HTTP_201_CREATED)
def provision_officer(
    payload: CreateOfficerRequest,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    email = payload.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="Email already registered.")

    role = "admin" if payload.access_level == "admin" else "officer"
    user = User(email=email, password_hash=hash_password(payload.password), role=role, is_active=True)
    db.add(user)
    db.flush()

    emp_id = _next_employee_id(db, payload.district)
    emp = GovernmentEmployee(
        user_id=user.id,
        employee_id=emp_id,
        full_name=payload.full_name.strip(),
        designation=payload.designation.strip(),
        department=payload.department.strip(),
        district=payload.district.strip(),
        state=payload.state.strip(),
        access_level=payload.access_level,
    )
    db.add(emp)
    log_audit(
        db,
        action="OFFICER_PROVISIONED",
        entity_type="government_employee",
        entity_id=emp_id,
        details={"district": emp.district, "access_level": emp.access_level},
        actor=admin_user,
    )
    db.commit()
    db.refresh(user)
    return _serialize_user(user)

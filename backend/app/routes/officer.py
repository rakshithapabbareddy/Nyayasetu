from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.ai.nayana.factor_analysis import run_cohort_cluster_analysis
from app.ai.nayana.vulnerability_scoring import DEFAULT_THRESHOLDS, DEFAULT_WEIGHTS, normalize_weights
from app.auth.dependencies import (
    can_officer_access_district,
    officer_district_scope,
    require_admin,
    require_officer,
)
from app.database.session import get_db
from app.models import (
    AppealRecord,
    Application,
    AuditLog,
    DistrictBudget,
    DocumentUpload,
    Family,
    MedicalCondition,
    NayanaConfig,
    SchemeBudget,
    User,
    WelfareScheme,
)
from app.routes.citizen import serialize_application, serialize_family
from app.schemas.schemas import (
    AppealResolveRequest,
    ApplicationVerifyRequest,
    DistrictBudgetUpdateRequest,
    NayanaConfigUpdateRequest,
    SchemeBudgetUpdateRequest,
    SchemeRuleUpdateRequest,
)
from app.services.audit import log_audit, notify_user
from app.services.budget_sync import sync_budget_totals, validate_budget_for_approval
from app.services.eligibility import evaluate_scheme_eligibility
from app.services.nayana_service import (
    assess_and_persist_family,
    get_latest_assessment,
    get_nayana_config,
    serialize_assessment,
)

router = APIRouter(prefix="/api", tags=["Officer Administration"])


@router.get("/officer/dashboard")
def get_officer_dashboard(
    mandal: Optional[str] = Query(None),
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    fam_q = db.query(Family)
    app_q = db.query(Application).join(Family)
    bud_q = db.query(DistrictBudget)
    appeal_q = db.query(AppealRecord).join(Application).join(Family)

    if mandal and mandal != "ALL":
        fam_q = fam_q.filter(Family.mandal == mandal)
        app_q = app_q.filter(Family.mandal == mandal)
        appeal_q = appeal_q.filter(Family.mandal == mandal)

    families = fam_q.all()
    apps = app_q.all()
    budgets_snap = sync_budget_totals(db, "West Godavari")
    db.commit()
    budgets = bud_q.all()
    appeals = appeal_q.all()

    high_p = med_p = low_p = 0
    very_high = high_only = moderate = lower = 0
    for f in families:
        latest = get_latest_assessment(db, f.id)
        if not latest:
            continue
        if latest.priority_tier == "High Priority":
            high_p += 1
        elif latest.priority_tier == "Medium Priority":
            med_p += 1
        else:
            low_p += 1
        if latest.total_score >= 80:
            very_high += 1
        elif latest.total_score >= 60:
            high_only += 1
        elif latest.total_score >= 40:
            moderate += 1
        else:
            lower += 1

    total_budget = sum(b.total_budget for b in budgets)
    allocated_budget = sum(b.allocated_budget for b in budgets)
    remaining_budget = max(0.0, total_budget - allocated_budget)

    # Mandal-wise breakdown for West Godavari chart
    mandal_counts: dict[str, dict] = {}
    for a in apps:
        m = a.family.mandal or "Unspecified"
        mc = mandal_counts.setdefault(m, {"mandal": m, "applications": 0, "verified": 0, "pending": 0, "mismatch": 0})
        mc["applications"] += 1
        if a.verification_result == "verified":
            mc["verified"] += 1
        elif a.verification_result == "mismatch":
            mc["mismatch"] += 1
        else:
            mc["pending"] += 1

    scheme_counts: dict[str, int] = {}
    for a in apps:
        sn = a.scheme.name if a.scheme else "Other"
        scheme_counts[sn] = scheme_counts.get(sn, 0) + 1

    completed_apps = sum(
        1 for a in apps
        if (a.status or "").lower() in ("approved", "rejected", "rejected with reasons", "verified")
        or a.approved_amount is not None
    )
    pending_reviews = sum(
        1 for a in apps
        if a.verification_result == "pending" or (a.status or "").lower() in ("pending government verification", "submitted", "under verification", "under review")
    )
    pending_med_certs = (
        db.query(MedicalCondition)
        .filter(MedicalCondition.verification_status.in_(["pending", "PENDING_VERIFICATION"]))
        .count()
    )
    recent_logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(8).all()
    recent_activities = [
        {
            "id": l.id,
            "action": l.action.replace("_", " ").title(),
            "raw_action": l.action,
            "actor": l.actor_identifier,
            "role": l.actor_role,
            "entity_type": l.entity_type,
            "entity_id": l.entity_id,
            "created_at": l.created_at.isoformat() if l.created_at else None,
        }
        for l in recent_logs
    ]

    alerts = []
    if high_p > 0:
        alerts.append({
            "severity": "high",
            "title": f"{high_p} High-Priority Household(s)",
            "message": "Families scored ≥ 62 by NAYANA require timely officer verification and equitable review.",
            "link": "/officer/applicants",
        })
    mismatch_cnt = sum(1 for a in apps if a.verification_result == "mismatch")
    if mismatch_cnt > 0:
        alerts.append({
            "severity": "warning",
            "title": f"{mismatch_cnt} Document Mismatch(es)",
            "message": "Applications flagged for discrepancy require manual officer inspection or correction.",
            "link": "/officer/document-verification",
        })
    if pending_med_certs > 0:
        alerts.append({
            "severity": "info",
            "title": f"{pending_med_certs} Medical Certificate(s) Pending",
            "message": "Awaiting official hospital verification in the Document Verification Console.",
            "link": "/officer/document-verification",
        })
    pending_appeals_cnt = sum(1 for ap in appeals if ap.status in ("submitted", "under_review"))
    if pending_appeals_cnt > 0:
        alerts.append({
            "severity": "info",
            "title": f"{pending_appeals_cnt} Pending Appeal(s)",
            "message": "Citizen appeals are recorded for human review alongside verification history.",
            "link": "/officer/applicants",
        })

    return {
        "scope_district": "West Godavari, Andhra Pradesh",
        "scope_mandal": mandal or "ALL",
        "kpis": {
            "total_registered_families": len(families),
            "total_applications": len(apps),
            "pending_verification": sum(1 for a in apps if a.verification_result == "pending"),
            "verified_applications": sum(1 for a in apps if a.verification_result == "verified"),
            "completed_applications": completed_apps,
            "pending_reviews": pending_reviews,
            "pending_medical_certificates": pending_med_certs,
            "mismatch_applications": mismatch_cnt,
            "eligible_applicants": sum(1 for a in apps if a.eligibility_status == "eligible"),
            "high_priority": high_p,
            "medium_priority": med_p,
            "low_priority": low_p,
            "very_high_vulnerability": very_high,
            "high_vulnerability": very_high + high_only,
            "medium_vulnerability": moderate,
            "low_vulnerability": lower,
            "available_budget": round(total_budget, 2),
            "allocated_budget": round(allocated_budget, 2),
            "remaining_budget": round(remaining_budget, 2),
            "pending_appeals": pending_appeals_cnt,
        },
        "priority_distribution": [
            {"name": "High Priority", "value": high_p, "color": "#7C3AED"},
            {"name": "Medium Priority", "value": med_p, "color": "#F59E0B"},
            {"name": "Low Priority", "value": low_p, "color": "#10B981"},
        ],
        "vulnerability_distribution": [
            {"name": "Very High (80–100)", "value": very_high, "color": "#DC2626"},
            {"name": "High (60–79)", "value": high_only, "color": "#7C3AED"},
            {"name": "Moderate (40–59)", "value": moderate, "color": "#F59E0B"},
            {"name": "Lower (0–39)", "value": lower, "color": "#10B981"},
        ],
        "mandal_breakdown": sorted(mandal_counts.values(), key=lambda x: x["applications"], reverse=True)[:10],
        "scheme_breakdown": [{"scheme": k, "count": v} for k, v in sorted(scheme_counts.items(), key=lambda kv: kv[1], reverse=True)[:8]],
        "district_budgets": [
            {
                "district": b.district,
                "total_budget": round(b.total_budget, 2),
                "allocated_budget": round(b.allocated_budget, 2),
                "remaining_budget": round(max(0.0, b.total_budget - b.allocated_budget), 2),
            }
            for b in budgets
        ],
        "recent_activities": recent_activities,
        "alerts": alerts,
    }


@router.get("/households/search")
def search_households(
    q: Optional[str] = Query(None),
    limit: int = Query(30, ge=1, le=120),
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    """Search households by Household ID, Applicant Name, Application ID, or Mobile Number."""
    needle = (q or "").strip().lower()
    fams = db.query(Family).order_by(Family.id).all()
    results = []
    for f in fams:
        if not can_officer_access_district(user, f.district):
            continue
        app_codes = [a.application_code for a in f.applications]
        if needle:
            hay = " ".join([
                f.family_code or "",
                f.head_name or "",
                f.mobile_number or "",
                f.mandal or "",
                f.village_or_town or "",
                " ".join(app_codes),
            ]).lower()
            if needle not in hay:
                continue
        fam_data = serialize_family(f, db)
        fam_data["applications"] = [serialize_application(a, db) for a in f.applications]
        results.append(fam_data)
        if len(results) >= limit:
            break
    return {"total": len(results), "households": results}


@router.patch("/households/{family_id}/update-assessment-inputs")
def update_household_inputs_and_recalculate(
    family_id: int,
    payload: dict,
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    """Update household financial/medical inputs and immediately recalculate NAYANA score + priority + audit log."""
    fam = db.query(Family).filter(Family.id == family_id).first()
    if not fam:
        raise HTTPException(status_code=404, detail="Household not found.")
    if not can_officer_access_district(user, fam.district):
        raise HTTPException(status_code=403, detail="Unauthorized district scope.")

    prev_vals = {
        "annual_income": fam.annual_income,
        "monthly_medical_expenses": fam.monthly_medical_expenses,
        "dependents_count": fam.dependents_count,
        "housing_condition": fam.housing_condition,
    }
    if "annual_income" in payload and payload["annual_income"] is not None:
        fam.annual_income = max(0.0, float(payload["annual_income"]))
    if "monthly_medical_expenses" in payload and payload["monthly_medical_expenses"] is not None:
        m = max(0.0, float(payload["monthly_medical_expenses"]))
        fam.monthly_medical_expenses = m
        fam.annual_medical_expenses = round(m * 12.0, 2)
    if "dependents_count" in payload and payload["dependents_count"] is not None:
        fam.dependents_count = max(0, int(payload["dependents_count"]))
    if "housing_condition" in payload and payload["housing_condition"]:
        fam.housing_condition = str(payload["housing_condition"])

    new_assess = assess_and_persist_family(db, fam, verification_status=fam.verification_status)
    for app_rec in fam.applications:
        elig = evaluate_scheme_eligibility(fam, app_rec.scheme)
        app_rec.eligibility_status = elig["status"]
        app_rec.eligibility_reasons = elig["reasons"]
        app_rec.ai_priority = new_assess.priority_tier

    log_audit(
        db,
        action="HOUSEHOLD_UPDATED_REASSESSED",
        entity_type="family",
        entity_id=fam.family_code,
        details={
            "previous": prev_vals,
            "updated": {
                "annual_income": fam.annual_income,
                "monthly_medical_expenses": fam.monthly_medical_expenses,
                "dependents_count": fam.dependents_count,
                "housing_condition": fam.housing_condition,
            },
            "new_score": new_assess.total_score,
            "new_priority": new_assess.priority_tier,
            "reason": str(payload.get("reason") or "Officer updated household inputs and triggered NAYANA recalculation."),
        },
        actor=user,
    )
    db.commit()
    db.refresh(fam)
    out = serialize_family(fam, db)
    out["applications"] = [serialize_application(a, db) for a in fam.applications]
    return out


@router.get("/subsidies/tracking")
def list_subsidy_tracking(
    status_filter: Optional[str] = Query(None),
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    """Unified Approved Subsidies & Payment Tracking view (demo payment status workflow)."""
    from app.models import AllocationResult, OptimizationRun

    latest_ort = (
        db.query(OptimizationRun)
        .filter(OptimizationRun.method == "ortools")
        .order_by(OptimizationRun.created_at.desc())
        .first()
    )
    rec_map: dict[int, float] = {}
    if latest_ort:
        for ar in db.query(AllocationResult).filter(AllocationResult.run_id == latest_ort.id).all():
            rec_map[ar.application_id] = float(ar.recommended_amount or 0.0)

    bud_snap = sync_budget_totals(db, "West Godavari")
    total_budget = bud_snap["district_total_budget"]
    items = []
    for a in db.query(Application).join(Family).order_by(Application.id).all():
        if not can_officer_access_district(user, a.family.district):
            continue
        latest = get_latest_assessment(db, a.family_id)
        rec_amt = float(a.recommended_allocation_amount if a.recommended_allocation_amount is not None else rec_map.get(a.id, 0.0))
        app_amt = float(a.approved_amount or 0.0)
        st_low = (a.status or "").lower()
        if "paid" in st_low:
            pay_status = "Paid"
            paid_amt = app_amt
        elif "payment processing" in st_low:
            pay_status = "Payment Processing"
            paid_amt = 0.0
        elif "allocation confirmed" in st_low:
            pay_status = "Allocation Confirmed"
            paid_amt = 0.0
        elif "on hold" in st_low:
            pay_status = "On Hold"
            paid_amt = 0.0
        elif "failed" in st_low:
            pay_status = "Failed"
            paid_amt = 0.0
        elif st_low in ("approved", "verified") and app_amt > 0:
            pay_status = "Approved"
            paid_amt = 0.0
        else:
            pay_status = "Pending Approval"
            paid_amt = 0.0

        if status_filter and status_filter != "ALL" and pay_status != status_filter:
            continue

        items.append({
            "application_id": a.id,
            "application_code": a.application_code,
            "family_id": a.family_id,
            "family_code": a.family.family_code,
            "applicant_name": a.family.head_name or a.citizen.full_name,
            "mandal": a.family.mandal,
            "scheme_name": a.scheme.name,
            "min_grant": a.scheme.min_assistance,
            "max_grant": a.scheme.max_assistance,
            "vulnerability_score": latest.total_score if latest else 0.0,
            "priority_tier": latest.priority_tier if latest else "Unassessed",
            "eligibility_status": a.eligibility_status,
            "recommended_amount": rec_amt,
            "approved_amount": app_amt,
            "allocated_amount": app_amt if pay_status in ("Approved", "Allocation Confirmed", "Payment Processing", "Paid") else 0.0,
            "paid_amount": paid_amt,
            "payment_status": pay_status,
            "officer_remarks": a.officer_remarks,
        })

    items.sort(key=lambda r: (r["approved_amount"] > 0, r["recommended_amount"] > 0, r["vulnerability_score"]), reverse=True)
    return {
        "total_budget": round(total_budget, 2),
        "total_recommended": round(sum(x["recommended_amount"] for x in items), 2),
        "total_approved": round(sum(x["approved_amount"] for x in items), 2),
        "total_paid": round(sum(x["paid_amount"] for x in items), 2),
        "demo_note": "Payment statuses operate in a clearly labelled demonstration workflow (no live bank disbursement API connected).",
        "items": items,
    }


@router.put("/subsidies/{app_id}/action")
def update_subsidy_action(
    app_id: int,
    payload: dict,
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    """Approve/modify/reject subsidy or update demo payment tracking status with budget protection & audit log."""
    a = db.query(Application).filter(Application.id == app_id).first()
    if not a:
        raise HTTPException(status_code=404, detail="Application not found.")
    if not can_officer_access_district(user, a.family.district):
        raise HTTPException(status_code=403, detail="Unauthorized district scope.")

    action = str(payload.get("action") or "").strip()
    reason = str(payload.get("reason") or "").strip()
    amt = payload.get("amount")

    prev_status = a.status
    prev_amt = float(a.approved_amount or 0.0)

    if action in ("approve", "modify"):
        new_amt = float(amt if amt is not None else (a.recommended_allocation_amount or a.scheme.min_assistance))
        if new_amt <= 0:
            raise HTTPException(status_code=400, detail="Approved subsidy amount must be greater than ₹0.")
        bud_err = validate_budget_for_approval(db, a, new_amt)
        if bud_err:
            raise HTTPException(status_code=400, detail=bud_err)
        a.approved_amount = round(new_amt, 2)
        a.status = "Approved"
        a.verification_result = "verified"
    elif action == "reject":
        if len(reason) < 3:
            raise HTTPException(status_code=400, detail="Rejection reason is required.")
        a.approved_amount = 0.0
        a.status = "Rejected"
    elif action in ("Allocation Confirmed", "Payment Processing", "Paid", "On Hold", "Failed"):
        if float(a.approved_amount or 0.0) <= 0 and action in ("Allocation Confirmed", "Payment Processing", "Paid"):
            raise HTTPException(status_code=400, detail="Approve a positive subsidy amount before advancing payment status.")
        a.status = action
    else:
        raise HTTPException(status_code=400, detail=f"Unsupported subsidy action: {action}")

    snap = sync_budget_totals(db, a.family.district)
    a.officer_remarks = reason or a.officer_remarks
    a.reviewed_by = user.employee_profile.id
    log_audit(
        db,
        action=f"SUBSIDY_{action.upper().replace(' ', '_')}",
        entity_type="application",
        entity_id=a.application_code,
        details={
            "household_id": a.family.family_code,
            "previous_status": prev_status,
            "updated_status": a.status,
            "previous_amount": prev_amt,
            "updated_amount": float(a.approved_amount or 0.0),
            "reason": reason,
            "district_remaining_budget": snap["district_remaining_budget"],
        },
        actor=user,
    )
    db.commit()
    return {
        "application_code": a.application_code,
        "status": a.status,
        "approved_amount": float(a.approved_amount or 0.0),
        "budget_snapshot": snap,
    }


@router.get("/applicants")
def list_applicants(
    search: Optional[str] = Query(None),
    mandal: Optional[str] = Query(None),
    village: Optional[str] = Query(None),
    scheme_id: Optional[int] = Query(None),
    priority: Optional[str] = Query(None),
    verification: Optional[str] = Query(None),
    eligibility: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    q = db.query(Application).join(Family).join(WelfareScheme)
    if mandal and mandal != "ALL":
        q = q.filter(Family.mandal == mandal)
    if village and village != "ALL":
        q = q.filter(Family.village_or_town == village)
    if scheme_id:
        q = q.filter(Application.scheme_id == scheme_id)
    if verification and verification != "ALL":
        q = q.filter(Application.verification_result == verification)
    if eligibility and eligibility != "ALL":
        q = q.filter(Application.eligibility_status == eligibility)

    rows = []
    search_low = search.strip().lower() if search else None
    for a in q.all():
        fam = a.family
        cit = a.citizen
        latest = get_latest_assessment(db, fam.id)
        vuln_cat = latest.category if latest else "Unassessed"
        prio = a.ai_priority or (latest.priority_tier if latest else "Unassessed")
        if category and category != "ALL" and vuln_cat != category:
            continue
        if priority and priority != "ALL" and prio != priority:
            continue
        if search_low:
            haystack = " ".join([
                cit.person_id or "",
                fam.family_code or "",
                fam.head_name or cit.full_name or "",
                a.application_code or "",
                a.scheme.name or "",
                fam.mandal or "",
                fam.village_or_town or "",
                fam.ration_card_number or "",
            ]).lower()
            if search_low not in haystack:
                continue
        rows.append({
            "application_id": a.id,
            "application_code": a.application_code,
            "person_id": cit.person_id,
            "family_id": fam.id,
            "family_code": fam.family_code,
            "applicant_name": fam.head_name or cit.full_name,
            "district": fam.district,
            "mandal": fam.mandal,
            "village_or_town": fam.village_or_town,
            "scheme_id": a.scheme_id,
            "scheme_name": a.scheme.name,
            "household_income": fam.annual_income,
            "ration_card_type": fam.ration_card_type,
            "family_size": fam.family_size,
            "earning_members": fam.earning_members,
            "dependents_count": fam.dependents_count,
            "has_disability": fam.has_disability,
            "has_medical_condition": fam.has_medical_condition,
            "vulnerability_score": latest.total_score if latest else 0.0,
            "vulnerability_category": vuln_cat,
            "priority_tier": prio,
            "eligibility_status": a.eligibility_status,
            "verification_stage": a.verification_stage,
            "verification_result": a.verification_result,
            "documents_count": len(fam.documents),
            "documents_verified": fam.documents_verified,
            "is_synthetic": fam.is_synthetic,
            "status": a.status,
            "recommended_allocation_amount": a.recommended_allocation_amount,
            "approved_amount": a.approved_amount,
        })

    # Sort priority queue by vulnerability score descending
    rows.sort(key=lambda r: r["vulnerability_score"], reverse=True)
    return rows


@router.put("/applications/{app_id}/verify")
def verify_application(
    app_id: int,
    payload: ApplicationVerifyRequest,
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    app_rec = db.query(Application).filter(Application.id == app_id).first()
    if not app_rec:
        raise HTTPException(status_code=404, detail="Application not found.")
    if not can_officer_access_district(user, app_rec.family.district):
        raise HTTPException(status_code=403, detail="Unauthorized district scope.")

    fam = app_rec.family
    ver_res = payload.verification_result  # pending | verified | mismatch
    app_rec.verification_result = ver_res
    app_rec.verification_stage = "result" if ver_res in ("verified", "mismatch") else "pending_verification"

    fam.documents_verified = (ver_res == "verified") if payload.documents_verified is None else payload.documents_verified
    fam.verification_status = ver_res

    latest = get_latest_assessment(db, fam.id)
    if latest:
        latest.verification_status = ver_res

    # Sync scheme eligibility independently of AI vulnerability score
    elig = evaluate_scheme_eligibility(fam, app_rec.scheme)
    app_rec.eligibility_status = elig["status"]
    app_rec.eligibility_reasons = elig["reasons"]
    app_rec.reviewed_by = user.employee_profile.id
    app_rec.mismatch_reasons = payload.mismatch_reasons
    app_rec.missing_documents = payload.missing_documents
    if payload.officer_remarks is not None:
        app_rec.officer_remarks = payload.officer_remarks.strip()
    if payload.decision_reason is not None:
        app_rec.decision_reason = payload.decision_reason.strip()
    if payload.approved_amount is not None:
        new_approved = round(payload.approved_amount, 2)
        if ver_res == "verified" and new_approved > 0:
            bud_err = validate_budget_for_approval(db, app_rec, new_approved)
            if bud_err:
                raise HTTPException(status_code=400, detail=bud_err)
        app_rec.approved_amount = new_approved
    elif ver_res == "mismatch" or (payload.status_override or "").lower() == "rejected":
        app_rec.approved_amount = 0.0

    sync_budget_totals(db, app_rec.family.district)

    if payload.status_override:
        app_rec.status = payload.status_override
    elif ver_res == "verified":
        app_rec.status = "Approved" if (payload.approved_amount or 0) > 0 else "Verified"
    elif ver_res == "mismatch":
        app_rec.status = "Mismatch — Action Required"
    else:
        app_rec.status = "Pending Government Verification"

    now_iso = datetime.now(timezone.utc).isoformat()
    hist = list(app_rec.status_history or [])
    hist.append({
        "status": f"Officer Verification: {ver_res.title()}",
        "at": now_iso,
        "by": user.employee_profile.employee_id,
        "note": payload.officer_remarks or payload.decision_reason or f"Verification marked {ver_res}.",
    })
    app_rec.status_history = hist

    notify_user(
        db,
        app_rec.citizen.user_id,
        f"Application {app_rec.application_code} — {ver_res.upper()}",
        (
            f"West Godavari welfare officer updated your application for {app_rec.scheme.name}. "
            f"Government Verification Result: {ver_res.upper()}. "
            + (f"Remarks: {app_rec.officer_remarks}" if app_rec.officer_remarks else "")
        ),
        category="status",
        link="/citizen/applications",
    )
    log_audit(
        db,
        action="OFFICER_APPLICATION_VERIFIED",
        entity_type="application",
        entity_id=app_rec.application_code,
        details={
            "verification_result": ver_res,
            "eligibility": elig["status"],
            "approved_amount": app_rec.approved_amount,
        },
        actor=user,
    )
    db.commit()
    db.refresh(app_rec)
    return serialize_application(app_rec, db)


# --- NAYANA AI Management ---
@router.get("/nayana/assessments")
def list_nayana_assessments(
    mandal: Optional[str] = Query(None),
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    q = db.query(Family)
    if mandal and mandal != "ALL":
        q = q.filter(Family.mandal == mandal)
    out = []
    for fam in q.order_by(Family.id).all():
        latest = get_latest_assessment(db, fam.id)
        if latest:
            out.append(serialize_assessment(latest, fam))
    out.sort(key=lambda x: x["total_score"], reverse=True)
    return out


@router.get("/nayana/assessments/{family_id}")
def get_nayana_assessment_detail(family_id: int, user: User = Depends(require_officer), db: Session = Depends(get_db)):
    fam = db.query(Family).filter(Family.id == family_id).first()
    if not fam:
        raise HTTPException(status_code=404, detail="Family not found.")
    latest = get_latest_assessment(db, fam.id)
    if not latest:
        if not fam.citizen_confirmed:
            raise HTTPException(status_code=400, detail="Citizen has not confirmed final details yet.")
        latest = assess_and_persist_family(db, fam, verification_status=fam.verification_status)
        db.commit()
    data = serialize_assessment(latest, fam)
    data["family"] = serialize_family(fam, db)
    return data


@router.post("/nayana/reassess/{family_id}")
def reassess_family(family_id: int, user: User = Depends(require_officer), db: Session = Depends(get_db)):
    fam = db.query(Family).filter(Family.id == family_id).first()
    if not fam:
        raise HTTPException(status_code=404, detail="Family not found.")
    if not fam.citizen_confirmed:
        raise HTTPException(status_code=400, detail="Cannot run final AI assessment before citizen confirmation.")
    assessment = assess_and_persist_family(db, fam, verification_status=fam.verification_status)
    log_audit(
        db,
        action="NAYANA_REASSESSMENT",
        entity_type="family",
        entity_id=fam.family_code,
        details={"score": assessment.total_score, "priority": assessment.priority_tier},
        actor=user,
    )
    db.commit()
    return serialize_assessment(assessment, fam)


@router.get("/nayana/config")
def read_nayana_config(user: User = Depends(require_officer), db: Session = Depends(get_db)):
    weights, thresholds = get_nayana_config(db)
    return {
        "weights": weights,
        "thresholds": thresholds,
        "defaults": {"weights": DEFAULT_WEIGHTS, "thresholds": DEFAULT_THRESHOLDS},
        "disclaimer": "Weights and priority thresholds are demonstration assumptions, not validated government policy.",
    }


@router.put("/nayana/config")
def update_nayana_config(
    payload: NayanaConfigUpdateRequest,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    norm_w = normalize_weights(payload.weights)
    cfg = db.query(NayanaConfig).filter(NayanaConfig.config_key == "default").first()
    if not cfg:
        cfg = NayanaConfig(config_key="default", weights=norm_w, thresholds=payload.thresholds)
        db.add(cfg)
    else:
        cfg.weights = norm_w
        cfg.thresholds = payload.thresholds
    cfg.updated_by = user.employee_profile.id
    log_audit(db, action="NAYANA_CONFIG_UPDATED", entity_type="nayana_config", entity_id="default", details={"weights": norm_w}, actor=user)
    db.commit()
    return {"weights": norm_w, "thresholds": payload.thresholds, "message": "NAYANA weights updated."}


@router.get("/nayana/cluster-analysis")
def get_cluster_analysis(
    mandal: Optional[str] = Query(None),
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    q = db.query(Family)
    if mandal and mandal != "ALL":
        q = q.filter(Family.mandal == mandal)
    records = []
    for fam in q.all():
        latest = get_latest_assessment(db, fam.id)
        if not latest:
            continue
        fs = {fc.factor_key: fc.normalized_score for fc in latest.factor_contributions}
        records.append({"family_code": fam.family_code, "total_score": latest.total_score, "factor_scores": fs})
    result = run_cohort_cluster_analysis(records, n_clusters=4)
    if result["status"] == "completed":
        assign = result["assignments"]
        for fam in q.all():
            latest = get_latest_assessment(db, fam.id)
            if latest and fam.family_code in assign:
                latest.cluster_label = assign[fam.family_code]
        db.commit()
    return result


# --- Eligibility Rules ---
@router.get("/eligibility/evaluate/{app_id}")
def evaluate_application_eligibility(app_id: int, user: User = Depends(require_officer), db: Session = Depends(get_db)):
    app_rec = db.query(Application).filter(Application.id == app_id).first()
    if not app_rec:
        raise HTTPException(status_code=404, detail="Application not found.")
    elig = evaluate_scheme_eligibility(app_rec.family, app_rec.scheme)
    latest = get_latest_assessment(db, app_rec.family_id)
    return {
        "application_code": app_rec.application_code,
        "family_code": app_rec.family.family_code,
        "scheme_name": app_rec.scheme.name,
        "eligibility": elig,
        "nayana_score_reference": latest.total_score if latest else None,
        "note": "NAYANA vulnerability score is shown purely for context and NEVER determines eligibility.",
    }


@router.put("/schemes/{scheme_id}/rules")
def update_scheme_rules(
    scheme_id: int,
    payload: SchemeRuleUpdateRequest,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    scheme = db.query(WelfareScheme).filter(WelfareScheme.id == scheme_id).first()
    if not scheme:
        raise HTTPException(status_code=404, detail="Scheme not found.")
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(scheme, field, val)
    log_audit(db, action="SCHEME_RULES_UPDATED", entity_type="welfare_scheme", entity_id=scheme.code, details=payload.model_dump(exclude_unset=True), actor=user)
    db.commit()
    return {"message": "Scheme rules updated.", "scheme_code": scheme.code}


# --- Budget Management ---
@router.get("/budgets/districts")
def list_district_budgets(user: User = Depends(require_officer), db: Session = Depends(get_db)):
    sync_budget_totals(db, "West Godavari")
    db.commit()
    items = db.query(DistrictBudget).order_by(DistrictBudget.district).all()
    return [
        {
            "id": b.id,
            "district": b.district,
            "fiscal_year": b.fiscal_year,
            "total_budget": b.total_budget,
            "allocated_budget": b.allocated_budget,
            "remaining_budget": round(max(0.0, b.total_budget - b.allocated_budget), 2),
            "utilization_pct": round((b.allocated_budget / b.total_budget * 100.0) if b.total_budget > 0 else 0.0, 2),
            "reserved_contingency": b.reserved_contingency,
            "updated_at": b.updated_at.isoformat() if b.updated_at else None,
        }
        for b in items
    ]


@router.put("/budgets/districts/{budget_id}")
def update_district_budget(
    budget_id: int,
    payload: DistrictBudgetUpdateRequest,
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    b = db.query(DistrictBudget).filter(DistrictBudget.id == budget_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="District budget not found.")
    b.total_budget = payload.total_budget
    b.reserved_contingency = payload.reserved_contingency
    if payload.fiscal_year:
        b.fiscal_year = payload.fiscal_year
    b.updated_by = user.employee_profile.id
    log_audit(db, action="DISTRICT_BUDGET_UPDATED", entity_type="district_budget", entity_id=b.district, details=payload.model_dump(), actor=user)
    db.commit()
    return {"message": "District budget updated.", "id": b.id, "total_budget": b.total_budget}


@router.get("/budgets/schemes")
def list_scheme_budgets(user: User = Depends(require_officer), db: Session = Depends(get_db)):
    sync_budget_totals(db, "West Godavari")
    db.commit()
    out = []
    for sb in db.query(SchemeBudget).join(DistrictBudget).join(WelfareScheme).order_by(WelfareScheme.name).all():
        out.append({
            "id": sb.id,
            "district_budget_id": sb.district_budget_id,
            "district": sb.district_budget.district,
            "scheme_id": sb.scheme_id,
            "scheme_code": sb.scheme.code,
            "scheme_name": sb.scheme.name,
            "available_budget": sb.available_budget,
            "allocated_budget": sb.allocated_budget,
            "remaining_budget": round(max(0.0, sb.available_budget - sb.allocated_budget), 2),
            "utilization_pct": round((sb.allocated_budget / sb.available_budget * 100.0) if sb.available_budget > 0 else 0.0, 2),
            "min_assistance": sb.min_assistance,
            "max_assistance": sb.max_assistance,
            "max_beneficiaries": sb.max_beneficiaries,
            "updated_at": sb.updated_at.isoformat() if sb.updated_at else None,
        })
    return out


@router.put("/budgets/schemes/{sb_id}")
def update_scheme_budget(
    sb_id: int,
    payload: SchemeBudgetUpdateRequest,
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    sb = db.query(SchemeBudget).filter(SchemeBudget.id == sb_id).first()
    if not sb:
        raise HTTPException(status_code=404, detail="Scheme budget not found.")
    if payload.min_assistance > payload.max_assistance:
        raise HTTPException(status_code=400, detail="Minimum assistance cannot exceed maximum assistance.")
    sb.available_budget = payload.available_budget
    sb.min_assistance = payload.min_assistance
    sb.max_assistance = payload.max_assistance
    sb.max_beneficiaries = payload.max_beneficiaries
    log_audit(db, action="SCHEME_BUDGET_UPDATED", entity_type="scheme_budget", entity_id=str(sb.id), details=payload.model_dump(), actor=user)
    db.commit()
    return {"message": "Scheme budget updated.", "id": sb.id}


# --- Appeals Management ---
@router.get("/appeals")
def list_appeals(
    status_filter: Optional[str] = Query(None, alias="status"),
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    q = db.query(AppealRecord).join(Application).join(Family)
    if status_filter and status_filter != "ALL":
        q = q.filter(AppealRecord.status == status_filter)
    out = []
    for ap in q.order_by(AppealRecord.created_at.desc()).all():
        app_rec = ap.application
        latest = get_latest_assessment(db, app_rec.family_id)
        out.append({
            "id": ap.id,
            "appeal_code": ap.appeal_code,
            "application_id": ap.application_id,
            "application_code": app_rec.application_code,
            "family_code": app_rec.family.family_code,
            "person_id": ap.citizen.person_id,
            "applicant_name": app_rec.family.head_name or ap.citizen.full_name,
            "district": app_rec.family.district,
            "mandal": app_rec.family.mandal,
            "scheme_name": app_rec.scheme.name,
            "vulnerability_score": latest.total_score if latest else None,
            "priority_tier": latest.priority_tier if latest else None,
            "reason": ap.reason,
            "supporting_details": ap.supporting_details,
            "status": ap.status,
            "officer_notes": ap.officer_notes,
            "created_at": ap.created_at.isoformat() if ap.created_at else None,
            "resolved_at": ap.resolved_at.isoformat() if ap.resolved_at else None,
        })
    return out


@router.put("/appeals/{appeal_id}/resolve")
def resolve_appeal(
    appeal_id: int,
    payload: AppealResolveRequest,
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    ap = db.query(AppealRecord).filter(AppealRecord.id == appeal_id).first()
    if not ap:
        raise HTTPException(status_code=404, detail="Appeal not found.")

    ap.status = payload.status
    ap.officer_notes = payload.officer_notes.strip()
    ap.resolved_by = user.employee_profile.id
    ap.resolved_at = datetime.now(timezone.utc)

    app_rec = ap.application
    hist = list(app_rec.status_history or [])
    hist.append({
        "status": f"Appeal {payload.status.replace('_', ' ').title()}",
        "at": ap.resolved_at.isoformat(),
        "by": user.employee_profile.employee_id,
        "note": payload.officer_notes,
    })
    app_rec.status_history = hist
    if payload.status == "reassessment_requested" and app_rec.family.citizen_confirmed:
        assess_and_persist_family(db, app_rec.family, verification_status=app_rec.family.verification_status)
        app_rec.status = "Under Review"
    elif payload.status == "upheld":
        app_rec.status = "Under Review"

    notify_user(
        db,
        ap.citizen.user_id,
        f"Appeal {ap.appeal_code} — {payload.status.replace('_', ' ').title()}",
        f"Officer response on your appeal for {app_rec.application_code}: {payload.officer_notes}",
        category="appeal",
        link="/citizen/applications",
    )
    log_audit(db, action="APPEAL_RESOLVED", entity_type="appeal", entity_id=ap.appeal_code, details={"status": payload.status}, actor=user)
    db.commit()
    return {"message": "Appeal decision recorded.", "appeal_code": ap.appeal_code, "status": ap.status}

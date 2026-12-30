"""Classical Optimization Routes — Google OR-Tools (Single Source of Truth).

Qiskit QAOA has been removed per requirements; OR-Tools is the sole optimization engine.
All budget figures, remaining balances, and application counts are computed live from
the shared SQLite database via sync_budget_totals().
"""
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth.dependencies import can_officer_access_district, officer_district_scope, require_officer
from app.database.session import get_db
from app.models import (
    AllocationResult,
    Application,
    Family,
    OptimizationRun,
    User,
    WelfareScheme,
)
from app.optimization.classical.ortools_allocator import (
    run_baseline_allocation,
    run_ortools_optimization,
)
from app.optimization.comparison.comparison_service import serialize_run_summary
from app.optimization.comparison.metrics import compute_fairness_metrics
from app.schemas.schemas import AllocationReviewRequest, OptimizationRunRequest
from app.services.audit import log_audit, notify_user
from app.services.budget_sync import sync_budget_totals, validate_budget_for_approval
from app.services.nayana_service import get_latest_assessment

router = APIRouter(prefix="/api/optimization", tags=["OR-Tools Optimization"])


def _next_run_code(db: Session, method: str) -> str:
    count = db.query(func.count(OptimizationRun.id)).scalar() or 0
    return f"OPT-{method.upper()[:3]}-{count + 1:04d}"


def _prepare_scope(db: Session, payload: OptimizationRunRequest):
    snap = sync_budget_totals(db, payload.district)
    all_dist_apps = db.query(Application).join(Family).filter(Family.district == payload.district).order_by(Application.id).all()
    if payload.scheme_id:
        apps = [a for a in all_dist_apps if a.scheme_id == payload.scheme_id]
    else:
        apps = all_dist_apps

    min_a = payload.min_assistance
    max_a = payload.max_assistance
    max_ben = payload.max_beneficiaries
    budget_limit = payload.budget_limit

    if payload.scheme_id:
        s_info = snap["schemes"].get(payload.scheme_id)
        if s_info:
            if budget_limit is None:
                budget_limit = min(s_info["scheme_available_budget"], snap["district_remaining_budget"])
            if min_a is None:
                min_a = s_info["min_assistance"]
            if max_a is None:
                max_a = s_info["max_assistance"]
            if max_ben is None:
                max_ben = s_info["max_beneficiaries"]
        else:
            scheme = db.query(WelfareScheme).filter(WelfareScheme.id == payload.scheme_id).first()
            if scheme:
                min_a = min_a if min_a is not None else scheme.min_assistance
                max_a = max_a if max_a is not None else scheme.max_assistance
    else:
        if budget_limit is None:
            budget_limit = snap["district_remaining_budget"]

    budget_limit = round(max(0.0, float(budget_limit if budget_limit is not None else snap["district_remaining_budget"])), 2)
    min_a = float(min_a if min_a is not None else 5000.0)
    max_a = float(max_a if max_a is not None else 50000.0)

    candidates = []
    for a in apps:
        latest = get_latest_assessment(db, a.family_id)
        # Only verified AND eligible applications enter the optimization candidate set
        is_verified = (a.verification_result or "").lower() == "verified"
        is_eligible_rule = (a.eligibility_status or "").lower() == "eligible"
        candidates.append({
            "application_id": a.id,
            "application_code": a.application_code,
            "family_id": a.family_id,
            "family_code": a.family.family_code,
            "vulnerability_score": float(latest.total_score) if latest else 50.0,
            "requested_amount": float(a.requested_amount),
            "is_eligible": bool(is_eligible_rule and is_verified),
            "eligibility_status": a.eligibility_status,
            "verification_result": a.verification_result,
            "employment_status": a.family.employment_status,
            "housing_condition": a.family.housing_condition,
        })
    return all_dist_apps, apps, candidates, budget_limit, min_a, max_a, max_ben, snap


def _persist_run(
    db: Session,
    user: User,
    payload: OptimizationRunRequest,
    result: dict,
    candidates: list[dict],
) -> OptimizationRun:
    fairness = compute_fairness_metrics(candidates, result["allocations"], result["budget_limit"])
    run = OptimizationRun(
        run_code=_next_run_code(db, result["method"]),
        district=payload.district,
        scheme_id=payload.scheme_id,
        method=result["method"],
        is_simulator=False,
        budget_limit=result["budget_limit"],
        total_allocated=result["total_allocated"],
        remaining_budget=result["remaining_budget"],
        budget_utilization_pct=result["budget_utilization_pct"],
        objective_value=result["objective_value"],
        execution_time_ms=result["execution_time_ms"],
        constraints_valid=bool(result["validation"]["valid"]),
        validation_report=result["validation"],
        fairness_metrics=fairness,
        parameters=result.get("parameters", {}),
        quantum_metadata=None,
        status="completed",
        created_by=user.employee_profile.id,
    )
    db.add(run)
    db.flush()

    for c in candidates:
        aid = c["application_id"]
        amt = float(result["allocations"].get(aid, 0.0))
        db.add(
            AllocationResult(
                run_id=run.id,
                application_id=aid,
                family_id=c["family_id"],
                vulnerability_score=c["vulnerability_score"],
                requested_amount=c["requested_amount"],
                recommended_amount=amt,
                was_repaired=False,
                is_selected=amt > 0,
                review_status="proposed",
            )
        )

    log_audit(
        db,
        action=f"OPTIMIZATION_RUN_{result['method'].upper()}",
        entity_type="optimization_run",
        entity_id=run.run_code,
        details={
            "district": run.district,
            "scheme_id": run.scheme_id,
            "budget_limit": run.budget_limit,
            "total_recommended": run.total_allocated,
            "valid": run.constraints_valid,
        },
        actor=user,
    )
    db.commit()
    db.refresh(run)
    return run


@router.get("/shared-inputs")
def get_shared_optimization_inputs(
    district: str = Query("West Godavari"),
    scheme_id: Optional[int] = Query(None),
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    """Single source of truth for OR-Tools Optimizer: live district & scheme budgets + full DB counts."""
    if not can_officer_access_district(user, district):
        raise HTTPException(status_code=403, detail="Unauthorized district scope.")

    req = OptimizationRunRequest(district=district, scheme_id=scheme_id)
    all_dist_apps, scoped_apps, candidates, budget_limit, min_a, max_a, max_ben, snap = _prepare_scope(db, req)
    db.commit()

    # District-wide counts (never restricted to selected scheme!)
    d_total = len(all_dist_apps)
    d_eligible = sum(1 for a in all_dist_apps if a.eligibility_status == "eligible")
    d_verified = sum(1 for a in all_dist_apps if a.verification_result == "verified")
    d_pending = sum(1 for a in all_dist_apps if a.verification_result == "pending")
    d_ineligible = sum(1 for a in all_dist_apps if a.eligibility_status == "ineligible")

    # Scheme-specific counts
    s_total = len(scoped_apps)
    s_eligible = sum(1 for a in scoped_apps if a.eligibility_status == "eligible")
    s_verified = sum(1 for a in scoped_apps if a.verification_result == "verified")
    s_pending = sum(1 for a in scoped_apps if a.verification_result == "pending")
    s_ineligible = sum(1 for a in scoped_apps if a.eligibility_status == "ineligible")
    opt_candidates = [c for c in candidates if c["is_eligible"]]

    scheme = db.query(WelfareScheme).filter(WelfareScheme.id == scheme_id).first() if scheme_id else None
    scheme_budget_info = snap["schemes"].get(scheme_id) if scheme_id else None

    # Latest OR-Tools run for this scope (or district)
    run_q = db.query(OptimizationRun).filter(OptimizationRun.district == district, OptimizationRun.method == "ortools")
    if scheme_id:
        run_q = run_q.filter(OptimizationRun.scheme_id == scheme_id)
    latest_ortools = run_q.order_by(OptimizationRun.created_at.desc()).first()

    return {
        "district": district,
        "scheme_id": scheme_id,
        "scheme_name": scheme.name if scheme else "All District Schemes",
        "objective": "Maximize equity-weighted welfare coverage within available scheme and district budgets.",
        "dataset_source": f"Live SQLite Database ({district})",
        # Budget Breakdown (Single Source of Truth)
        "district_total_budget": snap["district_total_budget"],
        "district_committed_budget": snap["district_committed_budget"],
        "district_remaining_budget": snap["district_remaining_budget"],
        "district_utilization_pct": snap["district_utilization_pct"],
        "district_approved_count": snap["approved_applications_count"],
        "scheme_total_budget": scheme_budget_info["scheme_total_budget"] if scheme_budget_info else snap["district_total_budget"],
        "scheme_committed_budget": scheme_budget_info["scheme_committed_budget"] if scheme_budget_info else snap["district_committed_budget"],
        "scheme_available_budget": scheme_budget_info["scheme_available_budget"] if scheme_budget_info else snap["district_remaining_budget"],
        "scheme_utilization_pct": scheme_budget_info["scheme_utilization_pct"] if scheme_budget_info else snap["district_utilization_pct"],
        "scheme_approved_count": scheme_budget_info["approved_applications_count"] if scheme_budget_info else snap["approved_applications_count"],
        "centralized_budget_limit": budget_limit,
        "min_assistance": round(min_a, 2),
        "max_assistance": round(max_a, 2),
        "max_beneficiaries": max_ben,
        "default_equity_alpha": 1.5,
        # Accurate Full-DB Application Counts (ZERO hardcoded 6!)
        "district_counts": {
            "total_applications": d_total,
            "eligible_applications": d_eligible,
            "verified_applications": d_verified,
            "pending_applications": d_pending,
            "ineligible_applications": d_ineligible,
        },
        "scheme_counts": {
            "total_applications": s_total,
            "eligible_applications": s_eligible,
            "verified_applications": s_verified,
            "pending_applications": s_pending,
            "ineligible_applications": s_ineligible,
            "optimization_candidates": len(opt_candidates),
        },
        "total_applications": d_total,
        "eligible_candidates": len(opt_candidates),
        "constraints": [
            f"Hard scheme budget cap ≤ INR {(scheme_budget_info['scheme_available_budget'] if scheme_budget_info else snap['district_remaining_budget']):,.0f}",
            f"Hard district remaining cap ≤ INR {snap['district_remaining_budget']:,.0f}",
            "Only verified, eligible applications enter optimization candidates",
            f"Per-beneficiary grant bounded: INR {min_a:,.0f} – INR {max_a:,.0f}",
        ],
        "latest_ortools_run": serialize_run_summary(latest_ortools) if latest_ortools else None,
        "all_scheme_budgets": list(snap["schemes"].values()),
    }


@router.post("/baseline")
def execute_baseline(
    payload: OptimizationRunRequest,
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    if not can_officer_access_district(user, payload.district):
        raise HTTPException(status_code=403, detail="Unauthorized district scope.")
    _, _, candidates, budget_limit, min_a, max_a, _, _ = _prepare_scope(db, payload)
    res = run_baseline_allocation(
        candidates, budget_limit, min_a, max_a, payload.equity_alpha, payload.selection_bonus
    )
    run = _persist_run(db, user, payload, res, candidates)
    return _serialize_run_detail(run, db)


@router.post("/classical")
def execute_classical(
    payload: OptimizationRunRequest,
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    if not can_officer_access_district(user, payload.district):
        raise HTTPException(status_code=403, detail="Unauthorized district scope.")
    _, _, candidates, budget_limit, min_a, max_a, max_ben, snap = _prepare_scope(db, payload)
    # Never allow optimization budget limit to exceed actual remaining district budget
    effective_limit = min(budget_limit, snap["district_remaining_budget"])
    if payload.scheme_id and payload.scheme_id in snap["schemes"]:
        effective_limit = min(effective_limit, snap["schemes"][payload.scheme_id]["scheme_available_budget"])
    res = run_ortools_optimization(
        candidates, effective_limit, min_a, max_a, payload.equity_alpha, payload.selection_bonus, max_ben
    )
    run = _persist_run(db, user, payload, res, candidates)
    return _serialize_run_detail(run, db)


def _serialize_run_detail(run: OptimizationRun, db: Session) -> dict:
    snap = sync_budget_totals(db, run.district)
    summary = serialize_run_summary(run)
    allocs = []
    for ar in sorted(run.allocations, key=lambda x: (-x.recommended_amount, -x.vulnerability_score)):
        app_rec = ar.application
        fam = app_rec.family if app_rec else None
        # Sync displayed approval status with the actual persistent Application record!
        app_approved_amt = float(app_rec.approved_amount or 0.0) if app_rec else 0.0
        app_status_low = (app_rec.status or "").lower() if app_rec else ""
        effective_review = ar.review_status
        effective_final = ar.final_approved_amount
        if app_rec and app_approved_amt > 0 and app_status_low not in ("rejected", "rejected with reasons", "cancelled"):
            if effective_review not in ("approved", "modified"):
                effective_review = "approved"
            effective_final = app_approved_amt
        elif app_rec and app_status_low in ("rejected", "rejected with reasons"):
            effective_review = "rejected"
            effective_final = 0.0

        allocs.append({
            "id": ar.id,
            "application_id": ar.application_id,
            "application_code": app_rec.application_code if app_rec else None,
            "family_id": ar.family_id,
            "family_code": fam.family_code if fam else None,
            "applicant_name": (fam.head_name if fam and fam.head_name else (app_rec.citizen.full_name if app_rec and app_rec.citizen else None)),
            "scheme_id": app_rec.scheme_id if app_rec else None,
            "scheme_name": app_rec.scheme.name if app_rec and app_rec.scheme else None,
            "min_assistance": app_rec.scheme.min_assistance if app_rec and app_rec.scheme else 0.0,
            "max_assistance": app_rec.scheme.max_assistance if app_rec and app_rec.scheme else 0.0,
            "eligibility_status": app_rec.eligibility_status if app_rec else None,
            "verification_result": app_rec.verification_result if app_rec else None,
            "application_status": app_rec.status if app_rec else None,
            "vulnerability_score": ar.vulnerability_score,
            "requested_amount": ar.requested_amount,
            "recommended_amount": ar.recommended_amount,
            "is_selected": ar.is_selected,
            "final_approved_amount": effective_final,
            "review_status": effective_review,
            "override_reason": ar.override_reason or (app_rec.decision_reason if app_rec else None),
        })
    summary["validation_report"] = run.validation_report
    summary["fairness_metrics"] = run.fairness_metrics
    summary["parameters"] = run.parameters
    summary["budget_snapshot"] = snap
    summary["allocations"] = allocs
    return summary


@router.get("/runs")
def list_runs(
    district: Optional[str] = Query(None),
    scheme_id: Optional[int] = Query(None),
    method: Optional[str] = Query("ortools"),
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    scope = officer_district_scope(user)
    effective = scope if scope else (district if district and district != "ALL" else None)
    q = db.query(OptimizationRun).filter(OptimizationRun.method != "qaoa")
    if effective:
        q = q.filter(OptimizationRun.district == effective)
    if scheme_id:
        q = q.filter(OptimizationRun.scheme_id == scheme_id)
    if method and method != "ALL":
        q = q.filter(OptimizationRun.method == method)
    return [serialize_run_summary(r) for r in q.order_by(OptimizationRun.created_at.desc()).all()]


@router.get("/runs/{run_id}")
def get_run_detail(run_id: int, user: User = Depends(require_officer), db: Session = Depends(get_db)):
    run = db.query(OptimizationRun).filter(OptimizationRun.id == run_id).first()
    if not run:
        raise HTTPException(status_code=404, detail="Optimization run not found.")
    if not can_officer_access_district(user, run.district):
        raise HTTPException(status_code=403, detail="Unauthorized district scope.")
    return _serialize_run_detail(run, db)


@router.post("/allocations/{allocation_id}/review")
def review_allocation(
    allocation_id: int,
    payload: AllocationReviewRequest,
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    ar = db.query(AllocationResult).filter(AllocationResult.id == allocation_id).first()
    if not ar:
        raise HTTPException(status_code=404, detail="Allocation record not found.")
    app_rec = ar.application
    if not can_officer_access_district(user, app_rec.family.district):
        raise HTTPException(status_code=403, detail="Unauthorized district scope.")

    prev_status = app_rec.status
    prev_approved = float(app_rec.approved_amount or 0.0)

    if payload.action == "approved":
        final_amt = round(float(ar.recommended_amount), 2)
        if final_amt <= 0:
            raise HTTPException(status_code=400, detail="Cannot approve ₹0 as a subsidy allocation.")
        if app_rec.verification_result != "verified":
            raise HTTPException(status_code=400, detail="Documents must be verified before approving subsidy allocation.")
        if app_rec.eligibility_status != "eligible":
            raise HTTPException(status_code=400, detail="Applicant must satisfy scheme eligibility rules before approval.")
        budget_err = validate_budget_for_approval(db, app_rec, final_amt)
        if budget_err:
            raise HTTPException(status_code=400, detail=budget_err)
        app_rec.status = "Approved"
        app_rec.approved_amount = final_amt
    elif payload.action == "modified":
        if payload.final_approved_amount is None or payload.final_approved_amount <= 0:
            raise HTTPException(status_code=400, detail="A positive modified subsidy amount is required.")
        final_amt = round(float(payload.final_approved_amount), 2)
        if app_rec.verification_result != "verified":
            raise HTTPException(status_code=400, detail="Documents must be verified before approving a modified amount.")
        budget_err = validate_budget_for_approval(db, app_rec, final_amt)
        if budget_err:
            raise HTTPException(status_code=400, detail=budget_err)
        app_rec.status = "Approved"
        app_rec.approved_amount = final_amt
    else:
        final_amt = 0.0
        app_rec.status = "Rejected with Reasons"
        app_rec.approved_amount = 0.0

    ar.review_status = payload.action
    ar.final_approved_amount = final_amt
    ar.override_reason = payload.override_reason.strip()
    ar.reviewed_by = user.employee_profile.id
    ar.reviewed_at = datetime.now(timezone.utc)
    app_rec.decision_reason = payload.override_reason.strip()

    # Synchronize SINGLE SOURCE OF TRUTH district & scheme budgets immediately
    snap = sync_budget_totals(db, app_rec.family.district)

    hist = list(app_rec.status_history or [])
    hist.append({
        "status": app_rec.status,
        "at": ar.reviewed_at.isoformat(),
        "by": user.employee_profile.employee_id,
        "note": f"Allocation {payload.action} (INR {final_amt:,.0f}): {payload.override_reason}",
    })
    app_rec.status_history = hist

    notify_user(
        db,
        app_rec.citizen.user_id,
        f"Allocation Decision — {app_rec.application_code}",
        f"Status: {app_rec.status}. Approved amount: INR {final_amt:,.0f}. Note: {payload.override_reason}",
        category="allocation",
        link="/citizen/applications",
    )
    log_audit(
        db,
        action="ALLOCATION_HUMAN_REVIEW",
        entity_type="allocation_result",
        entity_id=str(ar.id),
        details={
            "application_id": app_rec.application_code,
            "household_id": app_rec.family.family_code,
            "officer_id": user.employee_profile.employee_id,
            "previous_status": prev_status,
            "updated_status": app_rec.status,
            "previous_approved": prev_approved,
            "recommended": ar.recommended_amount,
            "final_approved": final_amt,
            "reason": payload.override_reason,
            "district_remaining_budget": snap["district_remaining_budget"],
        },
        actor=user,
    )
    db.commit()
    return {
        "message": f"Allocation marked as {payload.action}.",
        "final_approved_amount": final_amt,
        "application_status": app_rec.status,
        "budget_snapshot": snap,
    }

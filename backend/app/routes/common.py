from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.auth.dependencies import get_current_user, officer_district_scope, require_officer
from app.database.session import get_db
from app.models import (
    AllocationResult,
    AppealRecord,
    Application,
    AuditLog,
    DistrictBudget,
    Family,
    Notification,
    OptimizationRun,
    SchemeBudget,
    User,
)
from app.services.nayana_service import get_latest_assessment
from app.services.reports import generate_csv_bytes, generate_pdf_bytes

router = APIRouter(prefix="/api", tags=["Notifications, Audit & Reports"])


@router.get("/notifications")
def list_notifications(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    items = (
        db.query(Notification)
        .filter(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(50)
        .all()
    )
    return [
        {
            "id": n.id,
            "title": n.title,
            "message": n.message,
            "category": n.category,
            "is_read": n.is_read,
            "link": n.link,
            "created_at": n.created_at.isoformat() if n.created_at else None,
        }
        for n in items
    ]


@router.put("/notifications/{note_id}/read")
def mark_notification_read(note_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    n = db.query(Notification).filter(Notification.id == note_id, Notification.user_id == user.id).first()
    if not n:
        raise HTTPException(status_code=404, detail="Notification not found.")
    n.is_read = True
    db.commit()
    return {"ok": True}


@router.put("/notifications/read-all")
def mark_all_read(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.query(Notification).filter(Notification.user_id == user.id, Notification.is_read.is_(False)).update({"is_read": True})
    db.commit()
    return {"ok": True}


@router.get("/audit-logs")
def list_audit_logs(
    limit: int = Query(100, ge=1, le=500),
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit).all()
    return [
        {
            "id": l.id,
            "actor_role": l.actor_role,
            "actor_identifier": l.actor_identifier,
            "action": l.action,
            "entity_type": l.entity_type,
            "entity_id": l.entity_id,
            "details": l.details,
            "created_at": l.created_at.isoformat() if l.created_at else None,
        }
        for l in logs
    ]


@router.get("/reports/{report_type}")
def export_report(
    report_type: str,
    format: str = Query("csv", pattern="^(csv|pdf)$"),
    district: Optional[str] = Query(None),
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    scope = officer_district_scope(user)
    effective = scope if scope else (district if district and district != "ALL" else None)

    title = ""
    subtitle = f"Scope: {effective or 'All Districts'} | Export format: {format.upper()}"
    headers: list[str] = []
    rows: list[list] = []

    if report_type == "applicants":
        title = "Applicant Registration Report"
        headers = ["Person ID", "Family ID", "Applicant Name", "District", "Annual Income (INR)", "Family Size", "Dependents", "Docs Verified"]
        q = db.query(Family)
        if effective:
            q = q.filter(Family.district == effective)
        for f in q.all():
            rows.append([
                f.citizen.person_id, f.family_code, f.citizen.full_name, f.district,
                f.annual_income, f.family_size, f.dependents_count, "Yes" if f.documents_verified else "No"
            ])

    elif report_type == "vulnerability":
        title = "NAYANA Vulnerability Assessment Report"
        headers = ["Family ID", "District", "Score (0-100)", "Category", "Completeness %", "Verification", "Cluster"]
        q = db.query(Family)
        if effective:
            q = q.filter(Family.district == effective)
        for f in q.all():
            a = get_latest_assessment(db, f.id)
            if a:
                rows.append([f.family_code, f.district, a.total_score, a.category, a.data_completeness_pct, a.verification_status, a.cluster_label or "-"])

    elif report_type == "eligibility":
        title = "Scheme Eligibility Report"
        headers = ["App Code", "Family ID", "Scheme", "District", "Requested (INR)", "Eligibility", "Status", "NAYANA Score (Ref)"]
        q = db.query(Application).join(Family)
        if effective:
            q = q.filter(Family.district == effective)
        for app in q.all():
            a = get_latest_assessment(db, app.family_id)
            rows.append([
                app.application_code, app.family.family_code, app.scheme.name, app.family.district,
                app.requested_amount, app.eligibility_status, app.status, a.total_score if a else "-"
            ])

    elif report_type == "budgets":
        title = "District & Scheme Budget Report"
        headers = ["District", "Scheme", "Available Budget (INR)", "Allocated (INR)", "Remaining (INR)", "Min Cap", "Max Cap"]
        q = db.query(SchemeBudget).join(DistrictBudget)
        if effective:
            q = q.filter(DistrictBudget.district == effective)
        for sb in q.all():
            rows.append([
                sb.district_budget.district, sb.scheme.name, sb.available_budget,
                sb.allocated_budget, round(sb.available_budget - sb.allocated_budget, 2),
                sb.min_assistance, sb.max_assistance,
            ])

    elif report_type == "allocations":
        title = "Family-Wise Allocation Report"
        headers = ["Run Code", "Method", "Family ID", "App Code", "NAYANA Score", "Requested", "Recommended", "Approved", "Review Status"]
        q = db.query(AllocationResult).join(OptimizationRun)
        if effective:
            q = q.filter(OptimizationRun.district == effective)
        for ar in q.limit(500).all():
            rows.append([
                ar.run.run_code, ar.run.method, ar.application.family.family_code, ar.application.application_code,
                ar.vulnerability_score, ar.requested_amount, ar.recommended_amount,
                ar.final_approved_amount if ar.final_approved_amount is not None else "-", ar.review_status,
            ])

    elif report_type == "comparison":
        title = "Classical vs Quantum Optimization Comparison Report"
        headers = ["Run Code", "District", "Method", "Simulator?", "Budget (INR)", "Allocated (INR)", "Utilization %", "Objective", "Runtime (ms)", "Valid?"]
        q = db.query(OptimizationRun)
        if effective:
            q = q.filter(OptimizationRun.district == effective)
        for r in q.order_by(OptimizationRun.created_at.desc()).all():
            rows.append([
                r.run_code, r.district, r.method, "Yes (Sim)" if r.is_simulator else "No",
                r.budget_limit, r.total_allocated, r.budget_utilization_pct,
                r.objective_value, r.execution_time_ms, "PASS" if r.constraints_valid else "FAIL",
            ])

    elif report_type == "fairness":
        title = "Fairness & Equity Analysis Report"
        headers = ["Run Code", "Method", "Eligible", "Beneficiaries", "Coverage %", "High-Vuln Share %", "Priority Ratio", "Gini", "Unmet Demand (INR)"]
        q = db.query(OptimizationRun)
        if effective:
            q = q.filter(OptimizationRun.district == effective)
        for r in q.order_by(OptimizationRun.created_at.desc()).all():
            fm = r.fairness_metrics or {}
            rows.append([
                r.run_code, r.method, fm.get("eligible_count"), fm.get("beneficiaries_count"),
                fm.get("coverage_pct"), fm.get("high_vulnerability_share_pct"),
                fm.get("priority_ratio"), fm.get("gini_funded_allocations"), fm.get("unmet_demand"),
            ])

    elif report_type == "appeals":
        title = "Appeal Management Report"
        headers = ["Appeal Code", "App Code", "Person ID", "District", "Reason", "Status", "Officer Notes"]
        q = db.query(AppealRecord).join(Application).join(Family)
        if effective:
            q = q.filter(Family.district == effective)
        for ap in q.all():
            rows.append([
                ap.appeal_code, ap.application.application_code, ap.citizen.person_id,
                ap.application.family.district, ap.reason, ap.status, ap.officer_notes or "-",
            ])
    else:
        raise HTTPException(status_code=404, detail=f"Unknown report type '{report_type}'.")

    filename = f"nyayasetu_{report_type}_report.{format}"
    if format == "csv":
        content = generate_csv_bytes(headers, rows)
        return Response(
            content=content,
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    content = generate_pdf_bytes(title, subtitle, headers, rows)
    return Response(
        content=content,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )

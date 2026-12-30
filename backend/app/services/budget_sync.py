"""Single Source of Truth for District (₹48,00,000) and Scheme (₹2,50,000) Budgets.

Every budget figure across Overview Dashboard, District Budget Management,
OR-Tools Optimizer, Approved Subsidies & Payment Tracking, and Reports & Audit
is computed directly from committed/approved Application records in the DB.

RULES:
- District Remaining Budget = District Total Budget − Total Approved/Committed Allocations
- Scheme Available Budget   = Scheme Total Budget − Total Approved/Committed Allocations for that Scheme
- Recommended (unapproved) amounts NEVER reduce remaining budgets.
- Each application is counted at most once (prevents duplicate deductions).
"""
from typing import Optional
from sqlalchemy.orm import Session

from app.models import Application, DistrictBudget, Family, SchemeBudget

EXCLUDED_STATUSES = {"rejected", "rejected with reasons", "cancelled", "canceled"}


def _is_committed_application(app_rec: Application) -> bool:
    amt = float(app_rec.approved_amount or 0.0)
    if amt <= 0:
        return False
    st = (app_rec.status or "").strip().lower()
    if st in EXCLUDED_STATUSES:
        return False
    return True


def sync_budget_totals(db: Session, district: str = "West Godavari") -> dict:
    """Recompute and persist committed totals on DistrictBudget and SchemeBudget rows."""
    dist_budget = db.query(DistrictBudget).filter(DistrictBudget.district == district).first()
    if not dist_budget:
        return {
            "district": district,
            "district_total_budget": 0.0,
            "district_committed_budget": 0.0,
            "district_remaining_budget": 0.0,
            "district_utilization_pct": 0.0,
            "schemes": {},
        }

    # Count each application at most once
    apps = (
        db.query(Application)
        .join(Family)
        .filter(Family.district == district)
        .all()
    )

    by_scheme: dict[int, float] = {}
    committed_count_by_scheme: dict[int, int] = {}
    total_committed = 0.0
    total_committed_count = 0

    for a in apps:
        if _is_committed_application(a):
            amt = round(float(a.approved_amount), 2)
            by_scheme[a.scheme_id] = round(by_scheme.get(a.scheme_id, 0.0) + amt, 2)
            committed_count_by_scheme[a.scheme_id] = committed_count_by_scheme.get(a.scheme_id, 0) + 1
            total_committed = round(total_committed + amt, 2)
            total_committed_count += 1

    dist_budget.allocated_budget = total_committed

    schemes_map: dict[int, dict] = {}
    sb_rows = (
        db.query(SchemeBudget)
        .filter(SchemeBudget.district_budget_id == dist_budget.id)
        .all()
    )
    for sb in sb_rows:
        s_committed = round(by_scheme.get(sb.scheme_id, 0.0), 2)
        sb.allocated_budget = s_committed
        s_avail = round(max(0.0, float(sb.available_budget) - s_committed), 2)
        schemes_map[sb.scheme_id] = {
            "scheme_budget_id": sb.id,
            "scheme_id": sb.scheme_id,
            "scheme_name": sb.scheme.name if sb.scheme else "",
            "scheme_code": sb.scheme.code if sb.scheme else "",
            "scheme_total_budget": round(float(sb.available_budget), 2),
            "scheme_committed_budget": s_committed,
            "scheme_available_budget": s_avail,
            "scheme_utilization_pct": round((s_committed / sb.available_budget * 100.0) if sb.available_budget > 0 else 0.0, 2),
            "approved_applications_count": committed_count_by_scheme.get(sb.scheme_id, 0),
            "min_assistance": round(float(sb.min_assistance), 2),
            "max_assistance": round(float(sb.max_assistance), 2),
            "max_beneficiaries": sb.max_beneficiaries,
        }

    dist_total = round(float(dist_budget.total_budget), 2)
    dist_rem = round(max(0.0, dist_total - total_committed), 2)
    return {
        "district": district,
        "district_budget_id": dist_budget.id,
        "district_total_budget": dist_total,
        "district_committed_budget": total_committed,
        "district_remaining_budget": dist_rem,
        "district_utilization_pct": round((total_committed / dist_total * 100.0) if dist_total > 0 else 0.0, 2),
        "approved_applications_count": total_committed_count,
        "schemes": schemes_map,
    }


def validate_budget_for_approval(
    db: Session,
    app_rec: Application,
    new_amount: float,
) -> Optional[str]:
    """Return an error string if approving new_amount violates scheme or district budget, else None."""
    if new_amount < 0:
        return "Approved amount cannot be negative."

    snap = sync_budget_totals(db, app_rec.family.district)
    existing_for_this_app = float(app_rec.approved_amount or 0.0) if _is_committed_application(app_rec) else 0.0

    # Check district-wide cap (subtracting this app's prior commitment to avoid double-counting!)
    projected_district = round(snap["district_committed_budget"] - existing_for_this_app + new_amount, 2)
    if projected_district > snap["district_total_budget"] + 0.01:
        avail_dist = round(max(0.0, snap["district_total_budget"] - (snap["district_committed_budget"] - existing_for_this_app)), 2)
        return (
            f"Budget protection: approving INR {new_amount:,.0f} would exceed the West Godavari district budget "
            f"(available: INR {avail_dist:,.0f} of INR {snap['district_total_budget']:,.0f})."
        )

    # Check scheme-level cap
    s_info = snap["schemes"].get(app_rec.scheme_id)
    if s_info:
        projected_scheme = round(s_info["scheme_committed_budget"] - existing_for_this_app + new_amount, 2)
        if projected_scheme > s_info["scheme_total_budget"] + 0.01:
            avail_scheme = round(max(0.0, s_info["scheme_total_budget"] - (s_info["scheme_committed_budget"] - existing_for_this_app)), 2)
            return (
                f"Budget protection: approving INR {new_amount:,.0f} would exceed the budget for "
                f"'{s_info['scheme_name']}' (available: INR {avail_scheme:,.0f} of INR {s_info['scheme_total_budget']:,.0f})."
            )
    return None

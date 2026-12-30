"""Independent Constraint Validator & Deterministic Repair Protocol for Quantum Outputs.

Every raw bitstring returned by QAOA is audited independently before being shown
in NYAYASETU. Invalid solutions are explicitly rejected/flagged; if repaired, both
the raw quantum result and the repaired valid allocation are preserved transparently.
"""
from typing import Any


def validate_quantum_solution(
    candidates: list[dict[str, Any]],
    allocations: dict[int, float],
    budget_limit: float,
    min_assistance: float,
    max_assistance: float,
) -> dict[str, Any]:
    violations: list[str] = []
    total_allocated = 0.0
    eps = 1e-2

    for c in candidates:
        app_id = c["application_id"]
        amt = float(allocations.get(app_id, 0.0))
        total_allocated += amt

        if not c.get("is_eligible", False) and amt > eps:
            violations.append(f"Eligibility violation: application {app_id} is ineligible but assigned INR {amt:,.2f}.")
        if amt < -eps:
            violations.append(f"Negative grant violation: application {app_id} assigned INR {amt:,.2f}.")
        if amt > eps:
            cap = min(max_assistance, float(c["requested_amount"]))
            floor_amt = min(min_assistance, cap)
            if amt > cap + eps:
                violations.append(f"Upper bound violation: application {app_id} INR {amt:,.2f} > cap INR {cap:,.2f}.")
            if amt + eps < floor_amt:
                violations.append(f"Lower bound violation: application {app_id} INR {amt:,.2f} < min INR {floor_amt:,.2f}.")

    if total_allocated > budget_limit + eps:
        violations.append(
            f"Budget violation: total INR {total_allocated:,.2f} exceeds limit INR {budget_limit:,.2f}."
        )

    return {
        "valid": len(violations) == 0,
        "violations": violations,
        "total_allocated": round(total_allocated, 2),
        "budget_limit": round(budget_limit, 2),
        "checked_applications": len(candidates),
    }


def repair_quantum_allocations(
    candidates: list[dict[str, Any]],
    raw_allocations: dict[int, float],
    budget_limit: float,
    min_assistance: float,
    max_assistance: float,
) -> tuple[dict[int, float], list[str]]:
    """Deterministic repair preserving valid selections while strictly enforcing all hard constraints."""
    repaired = {c["application_id"]: 0.0 for c in candidates}
    actions: list[str] = []
    candidate_map = {c["application_id"]: c for c in candidates}

    # Step 1: Remove ineligible or out-of-bounds grants
    positive_ids = []
    for aid, raw_amt in raw_allocations.items():
        c = candidate_map.get(aid)
        if not c or raw_amt <= 0:
            continue
        if not c.get("is_eligible", False):
            actions.append(f"Zeroed ineligible application {aid}.")
            continue
        cap = min(max_assistance, float(c["requested_amount"]))
        floor_amt = min(min_assistance, cap)
        amt = min(float(raw_amt), cap)
        if amt < floor_amt:
            actions.append(f"Zeroed application {aid} below min assistance.")
            continue
        repaired[aid] = round(amt, 2)
        positive_ids.append(aid)

    # Step 2: If total exceeds budget, drop lowest vulnerability-per-rupee items until feasible
    total = sum(repaired.values())
    if total > budget_limit + 1e-2:
        ranked_for_removal = sorted(
            positive_ids,
            key=lambda aid: (
                float(candidate_map[aid]["vulnerability_score"]) / max(1.0, repaired[aid]),
                float(candidate_map[aid]["vulnerability_score"]),
            ),
        )
        for aid in ranked_for_removal:
            if total <= budget_limit + 1e-2:
                break
            removed = repaired[aid]
            repaired[aid] = 0.0
            total -= removed
            actions.append(
                f"Removed application {aid} (INR {removed:,.0f}) to satisfy hard budget cap INR {budget_limit:,.0f}."
            )

    return repaired, actions

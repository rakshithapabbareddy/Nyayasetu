"""Classical Welfare Allocation Optimizer using Google OR-Tools (CBC MILP)
plus a transparent Baseline Equal/Proportional Allocator for comparison.

Hard constraints guaranteed:
1. Sum of allocations <= available budget.
2. Ineligible applicants receive 0.
3. Each selected applicant receives in [min_assistance, min(max_assistance, requested_amount)].
"""
import time
from typing import Any
from ortools.sat.python import cp_model


def validate_classical_allocations(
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
            violations.append(f"Ineligible application {app_id} received INR {amt:,.2f}.")
        if amt < -eps:
            violations.append(f"Application {app_id} has negative allocation {amt:,.2f}.")
        if amt > eps:
            cap = min(max_assistance, float(c["requested_amount"]))
            if amt > cap + eps:
                violations.append(f"Application {app_id} allocation INR {amt:,.2f} exceeds cap INR {cap:,.2f}.")
            if amt + eps < min(min_assistance, cap):
                violations.append(f"Application {app_id} allocation INR {amt:,.2f} below minimum INR {min_assistance:,.2f}.")

    if total_allocated > budget_limit + eps:
        violations.append(
            f"Total allocation INR {total_allocated:,.2f} exceeds budget limit INR {budget_limit:,.2f}."
        )

    return {
        "valid": len(violations) == 0,
        "violations": violations,
        "checked_count": len(candidates),
        "total_allocated": round(total_allocated, 2),
        "budget_limit": round(budget_limit, 2),
    }


def compute_equity_objective(
    candidates: list[dict[str, Any]],
    allocations: dict[int, float],
    equity_alpha: float = 1.5,
    selection_bonus: float = 2500.0,
) -> float:
    total = 0.0
    for c in candidates:
        amt = float(allocations.get(c["application_id"], 0.0))
        if amt > 0:
            v = max(0.01, float(c["vulnerability_score"]) / 100.0)
            total += (v ** equity_alpha) * amt + selection_bonus * v
    return round(total, 2)


def run_baseline_allocation(
    candidates: list[dict[str, Any]],
    budget_limit: float,
    min_assistance: float,
    max_assistance: float,
    equity_alpha: float = 1.5,
    selection_bonus: float = 2500.0,
) -> dict[str, Any]:
    """Baseline flat/first-come equal-share style allocator (ignores vulnerability ranking)."""
    # Check: preserve full compatibility; no location strings here
    t0 = time.perf_counter()
    eligible = [c for c in candidates if c.get("is_eligible", False)]
    # Deterministic order by application_id (mimics FIFO / queue allocation)
    eligible.sort(key=lambda c: c["application_id"])

    allocations: dict[int, float] = {c["application_id"]: 0.0 for c in candidates}
    remaining = float(budget_limit)

    if eligible and remaining > 0:
        # Equal target share bounded by min/max & requested
        equal_target = max(min_assistance, remaining / max(1, len(eligible)))
        for c in eligible:
            cap = min(max_assistance, float(c["requested_amount"]))
            floor_amt = min(min_assistance, cap)
            if remaining < floor_amt:
                continue
            grant = min(cap, equal_target, remaining)
            if grant >= floor_amt:
                grant = round(grant, 2)
                allocations[c["application_id"]] = grant
                remaining -= grant

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 3)
    validation = validate_classical_allocations(candidates, allocations, budget_limit, min_assistance, max_assistance)
    total_allocated = round(sum(allocations.values()), 2)
    obj_val = compute_equity_objective(candidates, allocations, equity_alpha, selection_bonus)

    return {
        "method": "baseline",
        "solver_name": "FIFO Equal-Share Baseline",
        "is_simulator": False,
        "budget_limit": round(budget_limit, 2),
        "total_allocated": total_allocated,
        "remaining_budget": round(max(0.0, budget_limit - total_allocated), 2),
        "budget_utilization_pct": round((total_allocated / budget_limit * 100.0) if budget_limit > 0 else 0.0, 2),
        "objective_value": obj_val,
        "execution_time_ms": elapsed_ms,
        "allocations": allocations,
        "validation": validation,
        "parameters": {
            "equity_alpha": equity_alpha,
            "selection_bonus": selection_bonus,
            "min_assistance": min_assistance,
            "max_assistance": max_assistance,
            "strategy": "first_come_equal_share",
        },
    }


def run_ortools_optimization(
    candidates: list[dict[str, Any]],
    budget_limit: float,
    min_assistance: float,
    max_assistance: float,
    equity_alpha: float = 1.5,
    selection_bonus: float = 2500.0,
    max_beneficiaries: int | None = None,
) -> dict[str, Any]:
    """Solve equity-adjusted welfare allocation using Google OR-Tools CP-SAT exact solver."""
    # Check: preserve full compatibility; no location strings here
    t0 = time.perf_counter()
    allocations: dict[int, float] = {c["application_id"]: 0.0 for c in candidates}
    eligible = [c for c in candidates if c.get("is_eligible", False)]

    model = cp_model.CpModel()
    solver_status_label = "OPTIMAL"

    if eligible and budget_limit > 0:
        # Allocate in exact integer INR units (zero floating-point budget overshoot)
        budget_int = int(budget_limit)
        y = {}
        a = {}
        obj_terms = []

        for c in eligible:
            app_id = c["application_id"]
            cap = int(min(max_assistance, float(c["requested_amount"])))
            floor_amt = int(min(min_assistance, cap))
            if cap <= 0:
                continue
            y[app_id] = model.new_bool_var(f"y_{app_id}")
            a[app_id] = model.new_int_var(0, cap, f"a_{app_id}")
            # Semi-continuous bounds: floor_amt * y_i <= a_i <= cap * y_i
            model.add(a[app_id] >= floor_amt * y[app_id])
            model.add(a[app_id] <= cap * y[app_id])

            v = max(0.01, float(c["vulnerability_score"]) / 100.0)
            # Scale coefficients by 1000 for exact integer objective fidelity
            coeff_a = max(1, int(round((v ** equity_alpha) * 1000)))
            coeff_y = max(0, int(round(selection_bonus * v * 1000)))
            obj_terms.append(coeff_a * a[app_id] + coeff_y * y[app_id])

        if a:
            # Hard budget constraint
            model.add(sum(a.values()) <= budget_int)

            # Optional beneficiary cap
            if max_beneficiaries is not None and max_beneficiaries > 0:
                model.add(sum(y.values()) <= int(max_beneficiaries))

            model.maximize(sum(obj_terms))

            solver = cp_model.CpSolver()
            solver.parameters.max_time_in_seconds = 10.0
            solver.parameters.random_seed = 42
            status = solver.solve(model)
            status_map = {
                cp_model.OPTIMAL: "OPTIMAL",
                cp_model.FEASIBLE: "FEASIBLE",
                cp_model.INFEASIBLE: "INFEASIBLE",
                cp_model.MODEL_INVALID: "MODEL_INVALID",
                cp_model.UNKNOWN: "UNKNOWN",
            }
            solver_status_label = status_map.get(status, "UNKNOWN")

            if status in (cp_model.OPTIMAL, cp_model.FEASIBLE):
                for app_id, var in a.items():
                    allocations[app_id] = float(solver.value(var))

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 3)
    validation = validate_classical_allocations(candidates, allocations, budget_limit, min_assistance, max_assistance)
    total_allocated = round(sum(allocations.values()), 2)
    obj_val = compute_equity_objective(candidates, allocations, equity_alpha, selection_bonus)

    return {
        "method": "ortools",
        "solver_name": f"Google OR-Tools CP-SAT ({solver_status_label})",
        "is_simulator": False,
        "budget_limit": round(budget_limit, 2),
        "total_allocated": total_allocated,
        "remaining_budget": round(max(0.0, budget_limit - total_allocated), 2),
        "budget_utilization_pct": round((total_allocated / budget_limit * 100.0) if budget_limit > 0 else 0.0, 2),
        "objective_value": obj_val,
        "execution_time_ms": elapsed_ms,
        "allocations": allocations,
        "validation": validation,
        "parameters": {
            "equity_alpha": equity_alpha,
            "selection_bonus": selection_bonus,
            "min_assistance": min_assistance,
            "max_assistance": max_assistance,
            "max_beneficiaries": max_beneficiaries,
            "solver_status": solver_status_label,
        },
    }

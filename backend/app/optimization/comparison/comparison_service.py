"""Side-by-side comparison builder for Baseline, OR-Tools, and QAOA runs."""
from typing import Any
from app.models import OptimizationRun, Application, Family


def serialize_run_summary(run: OptimizationRun) -> dict[str, Any]:
    fm = run.fairness_metrics or {}
    vr = run.validation_report or {}
    return {
        "id": run.id,
        "run_code": run.run_code,
        "district": run.district,
        "scheme_id": run.scheme_id,
        "method": run.method,
        "is_simulator": run.is_simulator,
        "budget_limit": run.budget_limit,
        "total_allocated": run.total_allocated,
        "remaining_budget": run.remaining_budget,
        "budget_utilization_pct": run.budget_utilization_pct,
        "objective_value": run.objective_value,
        "execution_time_ms": run.execution_time_ms,
        "constraints_valid": run.constraints_valid,
        "raw_valid": vr.get("raw_valid", run.constraints_valid),
        "was_repaired": vr.get("repaired", False),
        "beneficiaries_count": fm.get("beneficiaries_count", 0),
        "coverage_pct": fm.get("coverage_pct", 0.0),
        "high_vulnerability_share_pct": fm.get("high_vulnerability_share_pct", 0.0),
        "priority_ratio": fm.get("priority_ratio", 0.0),
        "vulnerability_weighted_assistance": fm.get("vulnerability_weighted_assistance", 0.0),
        "avg_vulnerability_of_funded": fm.get("avg_vulnerability_of_funded", 0.0),
        "gini_funded_allocations": fm.get("gini_funded_allocations", 0.0),
        "unmet_demand": fm.get("unmet_demand", 0.0),
        "quantum_metadata": run.quantum_metadata,
        "created_at": run.created_at.isoformat() if run.created_at else None,
    }


def build_comparison_payload(
    runs: list[OptimizationRun],
    family_map: dict[int, Family],
    app_map: dict[int, Application],
) -> dict[str, Any]:
    """Compare latest run of each method (baseline, ortools, qaoa) with family-wise diff."""
    by_method: dict[str, OptimizationRun] = {}
    for r in sorted(runs, key=lambda x: x.created_at, reverse=True):
        if r.method not in by_method:
            by_method[r.method] = r

    summaries = {m: serialize_run_summary(r) for m, r in by_method.items()}

    # Build family-wise allocation diff across methods
    all_app_ids: set[int] = set()
    method_allocs: dict[str, dict[int, float]] = {}
    for m, r in by_method.items():
        method_allocs[m] = {}
        for ar in r.allocations:
            all_app_ids.add(ar.application_id)
            method_allocs[m][ar.application_id] = float(ar.recommended_amount)

    diffs = []
    for aid in sorted(all_app_ids):
        app = app_map.get(aid)
        if not app:
            continue
        fam = family_map.get(app.family_id)
        vuln = 0.0
        for r in by_method.values():
            for ar in r.allocations:
                if ar.application_id == aid:
                    vuln = float(ar.vulnerability_score)
                    break
        b_amt = method_allocs.get("baseline", {}).get(aid, 0.0)
        c_amt = method_allocs.get("ortools", {}).get(aid, 0.0)
        q_amt = method_allocs.get("qaoa", {}).get(aid, 0.0)
        if b_amt == 0 and c_amt == 0 and q_amt == 0:
            continue
        diffs.append({
            "application_id": aid,
            "application_code": app.application_code,
            "family_code": fam.family_code if fam else f"FAM-{app.family_id}",
            "vulnerability_score": vuln,
            "requested_amount": app.requested_amount,
            "baseline_amount": b_amt,
            "ortools_amount": c_amt,
            "qaoa_amount": q_amt,
            "delta_qaoa_vs_ortools": round(q_amt - c_amt, 2),
        })

    diffs.sort(key=lambda d: d["vulnerability_score"], reverse=True)

    return {
        "methods_available": list(summaries.keys()),
        "summaries": summaries,
        "family_allocations": diffs[:40],
        "disclaimer": (
            "All figures reflect actual measured executions persisted in the database. "
            "QAOA runs on a local Qiskit StatevectorSampler simulator over a compact QUBO "
            "sub-problem and does NOT claim quantum advantage."
        ),
    }

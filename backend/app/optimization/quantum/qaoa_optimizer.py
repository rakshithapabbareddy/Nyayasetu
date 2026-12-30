"""Quantum-Assisted Welfare Allocation Optimizer — IBM Qiskit + QAOA (Simulator).

IMPORTANT:
- Strictly separate from the NAYANA AI vulnerability scoring module.
- Executes on a LOCAL quantum simulator (Qiskit StatevectorSampler).
- Does NOT claim quantum advantage. Small sub-problems are solved honestly to
  benchmark QUBO/QAOA behavior, runtime, and constraint adherence against OR-Tools.
- Every raw QAOA bitstring is independently validated; invalid samples are flagged
  and deterministically repaired before returning.
"""
import time
from typing import Any
import numpy as np

from qiskit.primitives import StatevectorSampler
from qiskit_algorithms import QAOA
from qiskit_algorithms.optimizers import COBYLA

from app.optimization.quantum.qubo_model import build_welfare_qubo
from app.optimization.quantum.validation import (
    validate_quantum_solution,
    repair_quantum_allocations,
)


def _compute_objective(
    candidates: list[dict[str, Any]],
    allocations: dict[int, float],
    equity_alpha: float,
    selection_bonus: float,
) -> float:
    total = 0.0
    for c in candidates:
        amt = float(allocations.get(c["application_id"], 0.0))
        if amt > 0:
            v = max(0.01, float(c["vulnerability_score"]) / 100.0)
            total += (v ** equity_alpha) * amt + selection_bonus * v
    return round(total, 2)


def run_qaoa_optimization(
    candidates: list[dict[str, Any]],
    budget_limit: float,
    min_assistance: float,
    max_assistance: float,
    max_applicants: int = 5,
    reps: int = 1,
    maxiter: int = 60,
    equity_alpha: float = 1.5,
    selection_bonus: float = 2500.0,
    penalty_scale: float = 1.5,
    seed: int = 42,
) -> dict[str, Any]:
    """Run QUBO -> Ising -> QAOA on Qiskit's StatevectorSampler simulator."""
    t0 = time.perf_counter()

    all_alloc_raw: dict[int, float] = {c["application_id"]: 0.0 for c in candidates}
    eligible = [c for c in candidates if c.get("is_eligible", False)]

    # Prioritized sub-problem for tractable simulator qubit count
    eligible_sorted = sorted(eligible, key=lambda c: float(c["vulnerability_score"]), reverse=True)
    max_applicants = max(2, min(int(max_applicants), 6))
    sub = []
    for c in eligible_sorted[:max_applicants]:
        cap = min(max_assistance, float(c["requested_amount"]))
        floor_amt = min(min_assistance, cap)
        # Discrete tier grant chosen as 75-100% of cap aligned to practical step
        discrete_grant = round(max(floor_amt, cap), 2)
        item = dict(c)
        item["discrete_grant"] = discrete_grant
        sub.append(item)

    if not sub or budget_limit <= 0:
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 3)
        return {
            "method": "qaoa",
            "solver_name": "IBM Qiskit QAOA (Simulator)",
            "is_simulator": True,
            "budget_limit": round(budget_limit, 2),
            "total_allocated": 0.0,
            "remaining_budget": round(budget_limit, 2),
            "budget_utilization_pct": 0.0,
            "objective_value": 0.0,
            "execution_time_ms": elapsed_ms,
            "allocations": all_alloc_raw,
            "raw_allocations": all_alloc_raw,
            "repaired_ids": [],
            "validation": {
                "valid": True,
                "raw_valid": True,
                "repaired": False,
                "violations": [],
                "raw_violations": [],
                "repair_actions": [],
            },
            "quantum_metadata": {
                "backend": "Qiskit StatevectorSampler (local simulator)",
                "note": "No eligible applicants available for QAOA sub-problem.",
            },
            "parameters": {"max_applicants": max_applicants, "reps": reps, "maxiter": maxiter},
        }

    # Choose unit_size dynamically so slack variables stay small (<= 2-3 slack qubits)
    avg_grant = sum(item["discrete_grant"] for item in sub) / len(sub)
    unit_size = max(1000.0, round(max(avg_grant, budget_limit / 6.0) / 1000.0) * 1000.0)
    # Keep budget_units <= 7 so slack bits <= 3 (total qubits <= max_applicants + 3)
    while budget_limit / unit_size > 7.0:
        unit_size += 1000.0

    qubo_bundle = build_welfare_qubo(
        subproblem_candidates=sub,
        budget_limit=budget_limit,
        equity_alpha=equity_alpha,
        selection_bonus=selection_bonus,
        penalty_scale=penalty_scale,
        unit_size=unit_size,
    )

    ising_op = qubo_bundle["ising_operator"]
    sampler = StatevectorSampler(seed=seed)
    optimizer = COBYLA(maxiter=int(maxiter))

    # Deterministic initial variational parameters
    initial_point = np.array([0.4, 0.2] * int(reps), dtype=float)
    qaoa = QAOA(
        sampler=sampler,
        optimizer=optimizer,
        reps=int(reps),
        initial_point=initial_point,
    )
    qaoa_result = qaoa.compute_minimum_eigenvalue(ising_op)

    # Extract most probable bitstring from eigenstate / best measurement
    best_bitstring = None
    eigenstate = qaoa_result.eigenstate
    top_samples: list[dict[str, Any]] = []
    if hasattr(eigenstate, "items"):
        sorted_items = sorted(eigenstate.items(), key=lambda kv: float(kv[1]), reverse=True)
        for bs, prob in sorted_items[:8]:
            top_samples.append({"bitstring": str(bs), "probability": round(float(prob), 4)})
        if sorted_items:
            best_bitstring = str(sorted_items[0][0])
    elif qaoa_result.best_measurement:
        best_bitstring = str(qaoa_result.best_measurement.get("bitstring", ""))
        top_samples.append({
            "bitstring": best_bitstring,
            "probability": round(float(qaoa_result.best_measurement.get("probability", 1.0)), 4),
        })

    # Qiskit uses little-endian bit ordering: bitstring[-1] corresponds to qubit 0 (x_0)
    decision_bits: list[int] = []
    if best_bitstring:
        padded = best_bitstring.zfill(qubo_bundle["n_qubits"])
        bits_le = [int(ch) for ch in reversed(padded)]
        decision_bits = bits_le[: qubo_bundle["n_decision_vars"]]
    else:
        decision_bits = [0] * qubo_bundle["n_decision_vars"]

    for idx, item in enumerate(sub):
        if idx < len(decision_bits) and decision_bits[idx] == 1:
            all_alloc_raw[item["application_id"]] = float(item["discrete_grant"])

    # Independent validation of raw QAOA solution
    raw_validation = validate_quantum_solution(
        candidates, all_alloc_raw, budget_limit, min_assistance, max_assistance
    )

    final_allocations = dict(all_alloc_raw)
    repair_actions: list[str] = []
    repaired_ids: list[int] = []
    if not raw_validation["valid"]:
        final_allocations, repair_actions = repair_quantum_allocations(
            candidates, all_alloc_raw, budget_limit, min_assistance, max_assistance
        )
        for aid in all_alloc_raw:
            if abs(all_alloc_raw[aid] - final_allocations[aid]) > 1e-2:
                repaired_ids.append(aid)

    final_validation = validate_quantum_solution(
        candidates, final_allocations, budget_limit, min_assistance, max_assistance
    )

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 3)
    total_allocated = round(sum(final_allocations.values()), 2)
    raw_total = round(sum(all_alloc_raw.values()), 2)
    obj_val = _compute_objective(candidates, final_allocations, equity_alpha, selection_bonus)

    # Safe extraction of circuit metadata
    optimal_params = []
    if qaoa_result.optimal_point is not None:
        optimal_params = [round(float(x), 4) for x in qaoa_result.optimal_point]

    return {
        "method": "qaoa",
        "solver_name": "IBM Qiskit QAOA (StatevectorSampler Simulator)",
        "is_simulator": True,
        "budget_limit": round(budget_limit, 2),
        "total_allocated": total_allocated,
        "remaining_budget": round(max(0.0, budget_limit - total_allocated), 2),
        "budget_utilization_pct": round((total_allocated / budget_limit * 100.0) if budget_limit > 0 else 0.0, 2),
        "objective_value": obj_val,
        "execution_time_ms": elapsed_ms,
        "allocations": final_allocations,
        "raw_allocations": all_alloc_raw,
        "repaired_ids": repaired_ids,
        "validation": {
            "valid": final_validation["valid"],
            "raw_valid": raw_validation["valid"],
            "repaired": len(repair_actions) > 0,
            "violations": final_validation["violations"],
            "raw_violations": raw_validation["violations"],
            "repair_actions": repair_actions,
            "raw_total_allocated": raw_total,
            "final_total_allocated": total_allocated,
        },
        "quantum_metadata": {
            "backend": "Qiskit StatevectorSampler (local simulator — NOT real quantum hardware)",
            "quantum_advantage_claimed": False,
            "subproblem_size": len(sub),
            "subproblem_application_ids": [item["application_id"] for item in sub],
            "subproblem_family_codes": [item.get("family_code", f"APP-{item['application_id']}") for item in sub],
            "total_eligible_in_scope": len(eligible),
            "n_decision_vars": qubo_bundle["n_decision_vars"],
            "n_slack_vars": qubo_bundle["n_slack_vars"],
            "n_qubits": qubo_bundle["n_qubits"],
            "qaoa_reps_p": int(reps),
            "circuit_depth_layers": 1 + (2 * int(reps)),
            "cost_gates": int(reps) * qubo_bundle["n_qubits"],
            "mixer_gates": int(reps) * qubo_bundle["n_qubits"],
            "classical_optimizer": f"COBYLA (maxiter={maxiter})",
            "penalty_factor": qubo_bundle["penalty_factor"],
            "unit_size_inr": qubo_bundle["unit_size"],
            "budget_units": qubo_bundle["budget_units"],
            "qubo_formula": qubo_bundle["formula_summary"],
            "best_bitstring": best_bitstring,
            "decision_bits": decision_bits,
            "eigenvalue": round(float(qaoa_result.eigenvalue.real), 4) if qaoa_result.eigenvalue is not None else None,
            "optimal_params": optimal_params,
            "top_samples": top_samples,
            "pauli_terms_preview": qubo_bundle["pauli_terms_preview"],
            "simulator_disclaimer": (
                "QAOA executed on a local Qiskit statevector simulator over a prioritized "
                f"{len(sub)}-applicant QUBO sub-problem ({qubo_bundle['n_qubits']} qubits incl. slack). "
                "Classical OR-Tools covers the full eligible pool; no quantum advantage is claimed."
            ),
        },
        "parameters": {
            "max_applicants": max_applicants,
            "reps": int(reps),
            "maxiter": int(maxiter),
            "equity_alpha": equity_alpha,
            "selection_bonus": selection_bonus,
            "penalty_scale": penalty_scale,
            "seed": seed,
        },
    }

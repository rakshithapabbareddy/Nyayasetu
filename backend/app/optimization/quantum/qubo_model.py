"""QUBO & Ising Formulation Builder for NYAYASETU Welfare Allocation.

Strictly separate from NAYANA vulnerability assessment.
Follows Lucas (2014) penalty-based QUBO mapping using qiskit-optimization.

Mathematical Formulation:
Given m eligible applicants in the quantum sub-problem, each binary variable
x_i in {0, 1} decides whether applicant i receives their discrete scheme grant g_i.

Objective (maximize equity-weighted welfare value, converted to minimization):
    min_x  -sum_{i=1..m} u_i * x_i  +  P * (sum_{i=1..m} c_i * x_i + s - B_units)^2

where:
  - u_i = (v_i / 100)^alpha * g_i + selection_bonus * (v_i / 100)
  - c_i = integer discretized cost unit of grant g_i
  - B_units = integer discretized budget units
  - P = penalty factor > max_i(u_i) to discourage budget violations
"""
import math
from typing import Any
from qiskit_optimization import QuadraticProgram
from qiskit_optimization.converters import QuadraticProgramToQubo


def build_welfare_qubo(
    subproblem_candidates: list[dict[str, Any]],
    budget_limit: float,
    equity_alpha: float = 1.5,
    selection_bonus: float = 2500.0,
    penalty_scale: float = 1.5,
    unit_size: float = 5000.0,
) -> dict[str, Any]:
    """Build QuadraticProgram, convert to QUBO, and extract Ising Hamiltonian."""
    qp = QuadraticProgram(name="NYAYASETU_Welfare_QUBO")

    # Normalize discrete units so slack bits stay compact for local quantum simulator
    b_units = max(1, int(math.floor(budget_limit / unit_size)))
    # Ensure linear constraint coefficients stay small & faithful
    costs_units: list[int] = []
    utilities: list[float] = []
    grants: list[float] = []

    for idx, c in enumerate(subproblem_candidates):
        grant = float(c["discrete_grant"])
        v = max(0.01, float(c["vulnerability_score"]) / 100.0)
        util = round((v ** equity_alpha) * grant + selection_bonus * v, 2)
        c_unit = max(1, int(round(grant / unit_size)))

        qp.binary_var(name=f"x_{idx}")
        costs_units.append(c_unit)
        utilities.append(util)
        grants.append(grant)

    # Objective: maximize total equity-adjusted utility
    linear_obj = {f"x_{i}": utilities[i] for i in range(len(subproblem_candidates))}
    qp.maximize(linear=linear_obj)

    # Hard budget constraint in discretized units (converted to penalty term by QUBO converter)
    budget_expr = {f"x_{i}": costs_units[i] for i in range(len(subproblem_candidates))}
    qp.linear_constraint(linear=budget_expr, sense="<=", rhs=b_units, name="budget_cap")

    max_util = max(utilities) if utilities else 1.0
    penalty = round(penalty_scale * max_util, 2)

    # Explicitly keep QUBO compact: QuadraticProgramToQubo encodes inequality with binary slack vars
    converter = QuadraticProgramToQubo(penalty=penalty)
    qubo = converter.convert(qp)
    ising_op, offset = qubo.to_ising()

    n_total_vars = qubo.get_num_vars()
    n_decision_vars = len(subproblem_candidates)
    n_slack_vars = max(0, n_total_vars - n_decision_vars)

    # Extract compact summary of Pauli terms for UI transparency
    pauli_terms = [
        {"pauli": str(pauli), "coeff": round(float(coeff.real), 4)}
        for pauli, coeff in zip(ising_op.paulis.to_labels(), ising_op.coeffs)
    ][:24]

    return {
        "qp": qp,
        "qubo": qubo,
        "ising_operator": ising_op,
        "ising_offset": round(float(offset.real if hasattr(offset, "real") else offset), 4),
        "n_decision_vars": n_decision_vars,
        "n_slack_vars": n_slack_vars,
        "n_qubits": int(ising_op.num_qubits),
        "penalty_factor": penalty,
        "unit_size": unit_size,
        "budget_units": b_units,
        "costs_units": costs_units,
        "grants": grants,
        "utilities": utilities,
        "pauli_terms_preview": pauli_terms,
        "formula_summary": (
            "min_x -sum_i(u_i * x_i) + P * max(0, sum_i(c_i * x_i) - B_units)^2 "
            f"(P={penalty:,.2f}, B_units={b_units}, unit=INR {unit_size:,.0f})"
        ),
    }

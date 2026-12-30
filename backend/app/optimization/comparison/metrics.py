"""Fairness & Equity Analysis Metrics for Welfare Subsidy Allocations.

All metrics are computed deterministically from actual allocation outcomes and
NAYANA vulnerability scores—never fabricated.
"""
from typing import Any
import numpy as np


def _gini(values: list[float]) -> float:
    arr = np.array([max(0.0, float(v)) for v in values], dtype=float)
    if arr.size == 0 or arr.sum() == 0:
        return 0.0
    arr = np.sort(arr)
    n = arr.size
    index = np.arange(1, n + 1)
    return float(((2 * index - n - 1) * arr).sum() / (n * arr.sum()))


def compute_fairness_metrics(
    candidates: list[dict[str, Any]],
    allocations: dict[int, float],
    budget_limit: float,
) -> dict[str, Any]:
    eligible = [c for c in candidates if c.get("is_eligible", False)]
    total_allocated = sum(float(allocations.get(c["application_id"], 0.0)) for c in eligible)
    total_demand = sum(float(c["requested_amount"]) for c in eligible)
    unmet_demand = max(0.0, total_demand - total_allocated)

    funded = [c for c in eligible if float(allocations.get(c["application_id"], 0.0)) > 0]
    coverage_pct = (len(funded) / len(eligible) * 100.0) if eligible else 0.0

    # High-vulnerability share (score >= 60)
    high_vuln = [c for c in eligible if float(c["vulnerability_score"]) >= 60.0]
    very_high_vuln = [c for c in eligible if float(c["vulnerability_score"]) >= 80.0]
    high_vuln_amt = sum(float(allocations.get(c["application_id"], 0.0)) for c in high_vuln)
    high_vuln_share_pct = (high_vuln_amt / total_allocated * 100.0) if total_allocated > 0 else 0.0
    high_vuln_funded = sum(1 for c in high_vuln if float(allocations.get(c["application_id"], 0.0)) > 0)
    high_vuln_coverage_pct = (high_vuln_funded / len(high_vuln) * 100.0) if high_vuln else 0.0
    very_high_funded = sum(1 for c in very_high_vuln if float(allocations.get(c["application_id"], 0.0)) > 0)
    very_high_coverage_pct = (very_high_funded / len(very_high_vuln) * 100.0) if very_high_vuln else 0.0

    # Vulnerability-weighted average assistance
    vuln_weighted_sum = sum(
        float(allocations.get(c["application_id"], 0.0)) * (float(c["vulnerability_score"]) / 100.0)
        for c in eligible
    )
    avg_vuln_of_funded = (
        float(np.mean([float(c["vulnerability_score"]) for c in funded])) if funded else 0.0
    )

    # Disparity / Gini across funded households
    funded_amounts = [float(allocations.get(c["application_id"], 0.0)) for c in funded]
    gini_funded = _gini(funded_amounts)

    # Housing/employment group equity snapshot (to audit for unintended disparities)
    group_stats: dict[str, dict[str, Any]] = {}
    for c in eligible:
        grp = str(c.get("employment_status") or "unspecified").replace("_", " ").title()
        g = group_stats.setdefault(grp, {"eligible": 0, "funded": 0, "amount": 0.0, "avg_vuln_sum": 0.0})
        g["eligible"] += 1
        g["avg_vuln_sum"] += float(c["vulnerability_score"])
        amt = float(allocations.get(c["application_id"], 0.0))
        if amt > 0:
            g["funded"] += 1
            g["amount"] += amt

    employment_disparity = []
    for grp, g in sorted(group_stats.items()):
        employment_disparity.append({
            "group": grp,
            "eligible": g["eligible"],
            "funded": g["funded"],
            "coverage_pct": round(g["funded"] / g["eligible"] * 100.0, 1) if g["eligible"] else 0.0,
            "allocated_amount": round(g["amount"], 2),
            "avg_vulnerability": round(g["avg_vuln_sum"] / g["eligible"], 1) if g["eligible"] else 0.0,
        })

    # Need-aligned equity index (correlation proxy: ratio of high-vuln share to high-vuln population share)
    high_vuln_pop_share = (len(high_vuln) / len(eligible) * 100.0) if eligible else 0.0
    priority_ratio = (
        round(high_vuln_share_pct / high_vuln_pop_share, 2) if high_vuln_pop_share > 0 else 1.0
    )

    return {
        "eligible_count": len(eligible),
        "beneficiaries_count": len(funded),
        "coverage_pct": round(coverage_pct, 2),
        "total_demand": round(total_demand, 2),
        "unmet_demand": round(unmet_demand, 2),
        "budget_utilization_pct": round((total_allocated / budget_limit * 100.0) if budget_limit > 0 else 0.0, 2),
        "high_vulnerability_eligible": len(high_vuln),
        "high_vulnerability_share_pct": round(high_vuln_share_pct, 2),
        "high_vulnerability_coverage_pct": round(high_vuln_coverage_pct, 2),
        "very_high_vulnerability_coverage_pct": round(very_high_coverage_pct, 2),
        "priority_ratio": priority_ratio,
        "vulnerability_weighted_assistance": round(vuln_weighted_sum, 2),
        "avg_vulnerability_of_funded": round(avg_vuln_of_funded, 2),
        "gini_funded_allocations": round(gini_funded, 3),
        "employment_group_breakdown": employment_disparity,
        "explanations": {
            "high_vulnerability_share_pct": "Percentage of disbursed funds reaching families with NAYANA score >= 60.",
            "priority_ratio": "Share of funds to high-vulnerability families divided by their share of eligible applicants (>1.0 indicates pro-vulnerable prioritization).",
            "vulnerability_weighted_assistance": "Sum of (grant × vulnerability/100); higher indicates stronger need-alignment.",
            "gini_funded_allocations": "Dispersion among funded families (0 = equal grants, higher = steeper need-based differentiation).",
        },
    }

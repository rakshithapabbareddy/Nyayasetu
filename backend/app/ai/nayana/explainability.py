"""NAYANA — Domain-Wise Explainability Generator."""
from app.ai.nayana.vulnerability_scoring import NayanaAssessmentResult

LIMITATIONS_NOTICE = (
    "NAYANA provides transparent decision-support analysis using configurable demonstration "
    "weights (not validated government policy). AI assessment NEVER marks documents as "
    "government-verified and NEVER independently approves or rejects welfare subsidies. "
    "Final verification and allocation decisions remain with authorized West Godavari "
    "government welfare officers."
)


def build_explanation(family_code: str, result: NayanaAssessmentResult) -> dict:
    by_key = {f.factor_key: f for f in result.factors}
    top_factors = [f for f in result.factors if f.weighted_contribution >= 5.0][:3] or result.factors[:3]

    bullets: list[str] = []
    for f in result.factors:
        prefix = "Major driver" if f.weighted_contribution >= 10 else ("Moderate driver" if f.weighted_contribution >= 4 else "Minor factor")
        bullets.append(
            f"{prefix} — {f.factor_label} (+{f.weighted_contribution:.1f} pts; "
            f"score {f.normalized_score:.0f}/100 × {f.weight * 100:.0f}% wt): {f.rationale}"
        )

    driver_names = ", ".join(f.factor_label for f in top_factors)
    summary = (
        f"Family {family_code} received a multidimensional vulnerability score of "
        f"{result.total_score:.1f}/100 — {result.priority_tier} ({result.category}). "
        f"Key drivers: {driver_names}. Data completeness: {result.data_completeness_pct:.0f}%."
    )
    if result.missing_fields:
        summary += (
            f" Flagged missing details ({', '.join(result.missing_fields)}) were NOT treated "
            "as zero vulnerability and require verification."
        )

    domain_analyses = {
        "financial_vulnerability": f"{by_key['household_income'].normalized_score:.0f}/100 — {by_key['household_income'].rationale}" if "household_income" in by_key else "Unavailable",
        "medical_vulnerability": f"{by_key['medical_expenses'].normalized_score:.0f}/100 — {by_key['medical_expenses'].rationale}" if "medical_expenses" in by_key else "Unavailable",
        "disability_vulnerability": f"{by_key['disability_needs'].normalized_score:.0f}/100 — {by_key['disability_needs'].rationale}" if "disability_needs" in by_key else "Unavailable",
        "dependency_burden": f"{by_key['dependents'].normalized_score:.0f}/100 — {by_key['dependents'].rationale}" if "dependents" in by_key else "Unavailable",
        "employment_stability": f"{by_key['employment_status'].normalized_score:.0f}/100 — {by_key['employment_status'].rationale}" if "employment_status" in by_key else "Unavailable",
        "housing_vulnerability": f"{by_key['housing_conditions'].normalized_score:.0f}/100 — {by_key['housing_conditions'].rationale}" if "housing_conditions" in by_key else "Unavailable",
        "existing_benefits": f"{by_key['existing_benefits'].normalized_score:.0f}/100 — {by_key['existing_benefits'].rationale}" if "existing_benefits" in by_key else "Unavailable",
    }

    return {
        "summary": summary,
        "bullets": bullets,
        "domain_analyses": domain_analyses,
        "missing_fields": result.missing_fields,
        "limitations_note": LIMITATIONS_NOTICE,
    }

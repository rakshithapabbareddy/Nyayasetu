"""Scheme-Specific Eligibility Evaluation Service.

CRITICAL RULE:
Vulnerability scoring (NAYANA) and official scheme eligibility are STRICTLY SEPARATE.
This evaluator NEVER uses a family's NAYANA vulnerability score to reject an applicant.
"""
from typing import Any
from app.models import Family, WelfareScheme


def evaluate_scheme_eligibility(family: Family, scheme: WelfareScheme) -> dict[str, Any]:
    """Return {'status': 'eligible'|'ineligible'|'pending_verification', 'reasons': [...], 'checks': [...]}."""
    reasons: list[str] = []
    checks: list[dict[str, Any]] = []
    has_pending = False
    has_fail = False

    # 1. Scheme active check
    if not scheme.is_active:
        has_fail = True
        reasons.append(f"Scheme '{scheme.name}' is currently inactive.")
        checks.append({"rule": "Scheme Active", "passed": False, "detail": "Scheme is closed for applications."})
    else:
        checks.append({"rule": "Scheme Active", "passed": True, "detail": "Open for applications."})

    # 2. District restriction
    allowed_districts = scheme.eligible_districts or []
    if allowed_districts:
        ok = any(d.lower() == family.district.lower() for d in allowed_districts)
        checks.append({
            "rule": "District Residency",
            "passed": ok,
            "detail": f"Applicant district: {family.district}; allowed: {', '.join(allowed_districts)}.",
        })
        if not ok:
            has_fail = True
            reasons.append(f"Scheme is restricted to {', '.join(allowed_districts)} (household is in {family.district}).")
    else:
        checks.append({"rule": "District Residency", "passed": True, "detail": "All districts eligible."})

    # 3. Income ceiling
    if scheme.max_income_limit is not None:
        if family.annual_income is None:
            has_pending = True
            checks.append({"rule": "Income Ceiling", "passed": None, "detail": "Household income is missing; awaiting verification."})
            reasons.append("Household income information is required to verify scheme income limit.")
        else:
            ok = family.annual_income <= scheme.max_income_limit
            checks.append({
                "rule": "Income Ceiling",
                "passed": ok,
                "detail": f"Annual income INR {family.annual_income:,.0f} vs limit INR {scheme.max_income_limit:,.0f}.",
            })
            if not ok:
                has_fail = True
                reasons.append(
                    f"Annual income (INR {family.annual_income:,.0f}) exceeds statutory ceiling (INR {scheme.max_income_limit:,.0f})."
                )

    # 4. Medical need requirement
    if scheme.requires_medical_need:
        if family.annual_medical_expenses is None:
            has_pending = True
            checks.append({"rule": "Medical Need", "passed": None, "detail": "Medical expenditure missing; pending documentation."})
            reasons.append("Verified medical expense records are required for this health scheme.")
        else:
            ok = family.annual_medical_expenses >= (scheme.min_medical_expense or 0.0)
            checks.append({
                "rule": "Medical Need",
                "passed": ok,
                "detail": f"Medical expenses INR {family.annual_medical_expenses:,.0f} vs required min INR {scheme.min_medical_expense:,.0f}.",
            })
            if not ok:
                has_fail = True
                reasons.append(
                    f"Reported medical expenses (INR {family.annual_medical_expenses:,.0f}) are below minimum threshold (INR {scheme.min_medical_expense:,.0f})."
                )

    # 5. Disability requirement
    if scheme.requires_disability:
        ok = bool(family.has_disability)
        checks.append({
            "rule": "Disability Condition",
            "passed": ok,
            "detail": "Disability reported." if ok else "No disability reported on family profile.",
        })
        if not ok:
            has_fail = True
            reasons.append("This scheme requires a documented disability within the household.")

    # 6. Minimum dependents
    if scheme.min_dependents and scheme.min_dependents > 0:
        if family.dependents_count is None:
            has_pending = True
            checks.append({"rule": "Dependents Requirement", "passed": None, "detail": "Dependents count missing."})
            reasons.append("Dependents count is required to evaluate scheme criteria.")
        else:
            ok = family.dependents_count >= scheme.min_dependents
            checks.append({
                "rule": "Dependents Requirement",
                "passed": ok,
                "detail": f"{family.dependents_count} dependent(s) vs required min {scheme.min_dependents}.",
            })
            if not ok:
                has_fail = True
                reasons.append(f"Household has {family.dependents_count} dependent(s); scheme requires at least {scheme.min_dependents}.")

    # 7. Housing condition restriction
    allowed_housing = scheme.allowed_housing or []
    if allowed_housing:
        if not family.housing_condition:
            has_pending = True
            checks.append({"rule": "Housing Condition", "passed": None, "detail": "Housing condition missing."})
            reasons.append("Housing condition must be provided for this housing scheme.")
        else:
            ok = family.housing_condition.lower() in [h.lower() for h in allowed_housing]
            checks.append({
                "rule": "Housing Condition",
                "passed": ok,
                "detail": f"Housing: {family.housing_condition}; eligible: {', '.join(allowed_housing)}.",
            })
            if not ok:
                has_fail = True
                reasons.append(f"Housing type '{family.housing_condition}' is outside scheme criteria ({', '.join(allowed_housing)}).")

    # 8. Document verification
    if scheme.requires_document_verification:
        if not family.documents_verified:
            has_pending = True
            checks.append({"rule": "Document Verification", "passed": None, "detail": "Pending officer verification of supporting documents."})
            reasons.append("Supporting documents are awaiting verification by a district welfare officer.")
        else:
            checks.append({"rule": "Document Verification", "passed": True, "detail": "Documents verified by welfare officer."})

    if has_fail:
        status = "ineligible"
    elif has_pending:
        status = "pending_verification"
    else:
        status = "eligible"
        reasons = [f"Meets all statutory criteria for {scheme.name}. Note: Evaluated independently of NAYANA vulnerability score."]

    return {
        "status": status,
        "reasons": reasons,
        "checks": checks,
        "independent_of_ai_score": True,
    }

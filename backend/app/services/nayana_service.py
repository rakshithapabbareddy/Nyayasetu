"""Service bridging DB models, NAYANA AI scoring, and scheme recommendations."""
from typing import Optional
from sqlalchemy.orm import Session

from app.ai.nayana.vulnerability_scoring import (
    DEFAULT_THRESHOLDS,
    DEFAULT_WEIGHTS,
    calculate_vulnerability_score,
)
from app.ai.nayana.explainability import build_explanation
from app.models import (
    Family,
    NayanaConfig,
    VulnerabilityAssessment,
    VulnerabilityFactorContribution,
    WelfareScheme,
)


def get_nayana_config(db: Session) -> tuple[dict[str, float], dict[str, float]]:
    cfg = db.query(NayanaConfig).filter(NayanaConfig.config_key == "default").first()
    if not cfg:
        cfg = NayanaConfig(
            config_key="default",
            weights=dict(DEFAULT_WEIGHTS),
            thresholds=dict(DEFAULT_THRESHOLDS),
        )
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
    return dict(cfg.weights), dict(cfg.thresholds)


def recommend_suitable_schemes(db: Session, family: Family) -> list[dict]:
    """Identify potentially suitable schemes based on complete household profile.

    Respects mandatory statutory criteria while surfacing alternative schemes when
    one scheme's income limit is exceeded (e.g., Pink ration card with high medical burden).
    """
    schemes = db.query(WelfareScheme).filter(WelfareScheme.is_active.is_(True)).all()
    recs = []
    inc = family.annual_income
    med_annual = family.annual_medical_expenses or ((family.monthly_medical_expenses or 0.0) * 12.0)
    has_pwd = bool(family.has_disability or family.pwd_details)
    has_children = (family.children_count or 0) > 0
    has_elderly = (family.elderly_dependents or 0) > 0
    housing = (family.housing_condition or "").lower()

    for s in schemes:
        reasons = []
        fit = "potential"
        income_ok = (s.max_income_limit is None) or (inc is None) or (inc <= s.max_income_limit)

        if not income_ok:
            # Mandatory statutory income ceiling respected
            continue

        if s.requires_disability and not has_pwd:
            continue
        if s.requires_medical_need and med_annual < (s.min_medical_expense or 0.0):
            continue
        if s.allowed_housing and housing and housing not in [h.lower() for h in s.allowed_housing]:
            continue

        cat_low = s.category.lower()
        name_low = s.name.lower()
        if s.requires_disability and has_pwd:
            fit = "strong"
            reasons.append("Matches registered PwBD disability details in household.")
        elif s.requires_medical_need and med_annual >= (s.min_medical_expense or 10000):
            fit = "strong"
            reasons.append(f"High annual medical expenditure (INR {med_annual:,.0f}) aligns with healthcare relief.")
        elif ("education" in cat_low or "scholarship" in cat_low or "child" in cat_low) and has_children:
            fit = "strong"
            reasons.append(f"Household includes {family.children_count} child(ren).")
        elif "senior" in cat_low and has_elderly:
            fit = "strong"
            reasons.append(f"Household includes {family.elderly_dependents} elderly dependent(s).")
        elif s.allowed_housing and housing in [h.lower() for h in s.allowed_housing]:
            fit = "strong"
            reasons.append(f"Current housing ({housing.replace('_', ' ')}) meets scheme focus.")
        elif "agricultur" in cat_low and (family.employment_status in ("small_farmer", "agricultural_labour", "seasonal")):
            fit = "strong"
            reasons.append("Matches household agricultural livelihood.")
        elif "employment" in cat_low and family.employment_status in ("unemployed", "daily_wage", "seasonal", "informal"):
            fit = "strong"
            reasons.append("Matches livelihood/employment vulnerability.")
        elif "food" in cat_low and family.ration_card_type in ("white", "yellow", "annapurna"):
            fit = "strong"
            reasons.append(f"Aligned with {family.ration_card_type.title()} ration card eligibility.")
        elif "pension" in name_low and (has_elderly or has_pwd):
            fit = "strong"
            reasons.append("Elderly/PwBD household member may qualify for social security pension.")
        else:
            reasons.append("Potentially relevant subject to statutory document verification.")

        recs.append({
            "scheme_id": s.id,
            "code": s.code,
            "name": s.name,
            "category": s.category,
            "fit": fit,
            "reason": " ".join(reasons),
            "official_url": s.official_url,
            "direct_apply_enabled": s.direct_apply_enabled,
        })

    recs.sort(key=lambda r: (0 if r["fit"] == "strong" else 1, r["name"]))
    return recs[:8]


def assess_and_persist_family(
    db: Session,
    family: Family,
    verification_status: str = "pending",
    require_confirmation: bool = False,
) -> Optional[VulnerabilityAssessment]:
    """Compute & persist NAYANA assessment. Never marks govt verification as Verified."""
    if require_confirmation and not family.citizen_confirmed:
        raise ValueError("Citizen final review confirmation is required before running AI vulnerability assessment.")

    weights, thresholds = get_nayana_config(db)
    family_data = {
        "annual_income": family.annual_income,
        "family_size": family.family_size,
        "earning_members": family.earning_members,
        "dependents_count": family.dependents_count,
        "children_count": family.children_count,
        "elderly_dependents": family.elderly_dependents,
        "single_earner": family.single_earner,
        "significant_responsibilities": family.significant_responsibilities,
        "ration_card_type": family.ration_card_type,
        "annual_medical_expenses": family.annual_medical_expenses,
        "monthly_medical_expenses": family.monthly_medical_expenses,
        "medical_conditions": [
            {
                "monthly_expense": m.monthly_expense,
                "treatment_ongoing": m.treatment_ongoing,
                "long_term_required": m.long_term_required,
            }
            for m in (family.medical_conditions or [])
        ],
        "has_disability": family.has_disability,
        "disability_severity": family.disability_severity,
        "pwd_details": [
            {
                "disability_category": p.disability_category,
                "disability_percentage": p.disability_percentage,
            }
            for p in (family.pwd_details or [])
        ],
        "employment_status": family.employment_status,
        "occupation": family.occupation,
        "housing_condition": family.housing_condition,
        "sanitation_access": family.sanitation_access,
        "existing_benefits": family.existing_benefits or [],
    }

    res = calculate_vulnerability_score(family_data, weights=weights, thresholds=thresholds)
    exp = build_explanation(family.family_code, res)
    recs = recommend_suitable_schemes(db, family)

    assessment = VulnerabilityAssessment(
        family_id=family.id,
        total_score=res.total_score,
        category=res.category,
        priority_tier=res.priority_tier,
        weights_snapshot=res.weights_snapshot,
        data_completeness_pct=res.data_completeness_pct,
        missing_fields=exp["missing_fields"],
        explanation_summary=exp["summary"],
        explanation_bullets=exp["bullets"],
        domain_analyses=exp["domain_analyses"],
        recommended_schemes=recs,
        limitations_note=exp["limitations_note"],
        verification_status=verification_status,
    )
    db.add(assessment)
    db.flush()

    for f in res.factors:
        db.add(
            VulnerabilityFactorContribution(
                assessment_id=assessment.id,
                factor_key=f.factor_key,
                factor_label=f.factor_label,
                raw_value=f.raw_value,
                normalized_score=f.normalized_score,
                weight=f.weight,
                weighted_contribution=f.weighted_contribution,
                rationale=f.rationale,
            )
        )
    db.flush()
    return assessment


def get_latest_assessment(db: Session, family_id: int) -> Optional[VulnerabilityAssessment]:
    return (
        db.query(VulnerabilityAssessment)
        .filter(VulnerabilityAssessment.family_id == family_id)
        .order_by(VulnerabilityAssessment.assessed_at.desc(), VulnerabilityAssessment.id.desc())
        .first()
    )


def serialize_assessment(assessment: VulnerabilityAssessment, family: Optional[Family] = None) -> dict:
    fam = family or assessment.family
    return {
        "id": assessment.id,
        "family_id": assessment.family_id,
        "family_code": fam.family_code if fam else None,
        "district": fam.district if fam else None,
        "mandal": fam.mandal if fam else None,
        "village_or_town": fam.village_or_town if fam else None,
        "total_score": assessment.total_score,
        "category": assessment.category,
        "priority_tier": assessment.priority_tier,
        "weights_snapshot": assessment.weights_snapshot,
        "data_completeness_pct": assessment.data_completeness_pct,
        "missing_fields": assessment.missing_fields,
        "explanation_summary": assessment.explanation_summary,
        "explanation_bullets": assessment.explanation_bullets,
        "domain_analyses": assessment.domain_analyses or {},
        "recommended_schemes": assessment.recommended_schemes or [],
        "limitations_note": assessment.limitations_note,
        "cluster_label": assessment.cluster_label,
        "verification_status": assessment.verification_status,
        "assessed_at": assessment.assessed_at.isoformat() if assessment.assessed_at else None,
        "factors": [
            {
                "factor_key": fc.factor_key,
                "factor_label": fc.factor_label,
                "raw_value": fc.raw_value,
                "normalized_score": fc.normalized_score,
                "weight": fc.weight,
                "weighted_contribution": fc.weighted_contribution,
                "rationale": fc.rationale,
            }
            for fc in sorted(assessment.factor_contributions, key=lambda x: x.weighted_contribution, reverse=True)
        ],
    }

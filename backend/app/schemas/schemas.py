from datetime import date
from typing import Any, Optional
from pydantic import BaseModel, Field, field_validator


# --- Auth ---
class CitizenRegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=180)
    email: str = Field(..., min_length=5, max_length=255)
    date_of_birth: Optional[date] = None
    phone: str = Field(..., min_length=7, max_length=32)
    address: str = Field(..., min_length=4, max_length=500)
    district: str = Field("West Godavari", min_length=2, max_length=100)
    state: str = Field("Andhra Pradesh", min_length=2, max_length=100)
    mandal: Optional[str] = None
    village_or_town: Optional[str] = None
    pincode: Optional[str] = Field(None, max_length=10)
    password: str = Field(..., min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        v = v.strip().lower()
        if "@" not in v or "." not in v.split("@")[-1]:
            raise ValueError("Please provide a valid email address.")
        return v


class CitizenLoginRequest(BaseModel):
    identifier: str = Field(..., description="Email or Person ID")
    password: str = Field(..., min_length=1)


class OfficerLoginRequest(BaseModel):
    employee_id: str = Field(..., min_length=3, max_length=64)
    password: str = Field(..., min_length=1)


class ForgotPasswordRequest(BaseModel):
    email: str = Field(..., min_length=5)


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=10)
    new_password: str = Field(..., min_length=8, max_length=128)


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=180)
    phone: Optional[str] = Field(None, min_length=7, max_length=32)
    address: Optional[str] = Field(None, min_length=4, max_length=500)
    date_of_birth: Optional[date] = None
    mandal: Optional[str] = None
    village_or_town: Optional[str] = None
    pincode: Optional[str] = None
    preferred_language: Optional[str] = Field(None, pattern="^(en|te|auto)$")


class LanguageUpdateRequest(BaseModel):
    language: str = Field(..., pattern="^(en|te|auto)$")


class RationCardValidateRequest(BaseModel):
    ration_card_number: Optional[str] = None
    ration_card_type: Optional[str] = "white"


class CreateOfficerRequest(BaseModel):
    email: str = Field(..., min_length=5)
    full_name: str = Field(..., min_length=2, max_length=180)
    designation: str = Field(..., min_length=2, max_length=120)
    department: str = Field("West Godavari District Welfare Department", max_length=150)
    district: str = Field("West Godavari", min_length=2, max_length=100)
    mandal_scope: Optional[str] = "ALL"
    state: str = Field("Andhra Pradesh", min_length=2, max_length=100)
    access_level: str = Field("district_officer", pattern="^(district_officer|admin)$")
    password: str = Field(..., min_length=8, max_length=128)


# --- Family Registration (5-Step) ---
class FamilyMemberInput(BaseModel):
    id: Optional[int] = None
    name: str = Field(..., min_length=1, max_length=150)
    relationship_to_head: str = Field(..., min_length=1, max_length=64)
    age: int = Field(..., ge=0, le=120)
    gender: Optional[str] = None
    is_dependent: bool = False
    has_disability: bool = False
    employment_status: Optional[str] = None


class PwdDetailInput(BaseModel):
    member_name: str = Field(..., min_length=1, max_length=150)
    disability_category: str = Field(..., min_length=3, max_length=120)
    specific_disability_type: str = Field(..., min_length=2, max_length=120)
    udid_number: Optional[str] = Field(None, max_length=64)
    disability_percentage: Optional[float] = Field(None, ge=0, le=100)
    certificate_number: Optional[str] = Field(None, max_length=64)


class MedicalConditionInput(BaseModel):
    id: Optional[int] = None
    family_member_id: Optional[int] = None
    hospital_id: Optional[int] = None
    document_id: Optional[int] = None
    member_name: str = Field(..., min_length=1, max_length=150)
    condition_name: str = Field(..., min_length=2, max_length=180)
    medical_details: Optional[str] = Field(None, max_length=1000)
    treatment_ongoing: bool = True
    long_term_required: bool = False
    monthly_expense: Optional[float] = Field(None, ge=0)
    hospital_name: Optional[str] = Field(None, max_length=180)
    hospital_location: Optional[str] = Field(None, max_length=180)
    certificate_number: Optional[str] = Field(None, max_length=64)
    issuing_authority: Optional[str] = Field(None, max_length=160)


class MedicalCertificateVerifyRequest(BaseModel):
    status: str = Field(..., pattern="^(PENDING_VERIFICATION|VERIFIED|REJECTED)$")
    remarks: str = Field(..., min_length=3, max_length=1000)


class FamilyUpsertRequest(BaseModel):
    # Step 1: Basic Info & West Godavari Location
    head_name: Optional[str] = None
    head_age: Optional[int] = Field(None, ge=18, le=120)
    head_gender: Optional[str] = None
    mobile_number: Optional[str] = None
    address: Optional[str] = None
    state: Optional[str] = "Andhra Pradesh"
    district: Optional[str] = "West Godavari"
    mandal: Optional[str] = None
    village_or_town: Optional[str] = None
    municipality: Optional[str] = None
    pincode: Optional[str] = Field(None, max_length=10)
    family_size: Optional[int] = Field(None, ge=1, le=25)

    # Step 2: Financial & Dependencies
    annual_income: Optional[float] = Field(None, ge=0)
    earning_members: Optional[int] = Field(None, ge=0, le=20)
    dependents_count: Optional[int] = Field(None, ge=0, le=20)
    children_count: int = Field(0, ge=0, le=15)
    elderly_dependents: int = Field(0, ge=0, le=15)
    employment_status: Optional[str] = None
    occupation: Optional[str] = None
    single_earner: bool = False
    significant_responsibilities: bool = False
    housing_condition: Optional[str] = None
    sanitation_access: bool = True
    bank_account_linked: bool = True
    existing_benefits: list[str] = Field(default_factory=list)

    # Step 3: Ration Card / Income Certificate
    has_ration_card: bool = False
    ration_card_type: str = Field("none", pattern="^(white|pink|yellow|annapurna|other|none)$")
    ration_card_number: Optional[str] = None
    income_certificate_number: Optional[str] = None

    # Step 4: PwBD
    has_disability: bool = False
    disability_severity: str = Field("none", pattern="^(none|mild|moderate|severe)$")
    pwd_details: list[PwdDetailInput] = Field(default_factory=list)

    # Step 5: Medical
    has_medical_condition: bool = False
    annual_medical_expenses: Optional[float] = Field(None, ge=0)
    monthly_medical_expenses: Optional[float] = Field(None, ge=0)
    medical_conditions: list[MedicalConditionInput] = Field(default_factory=list)

    notes: Optional[str] = Field(None, max_length=1000)
    members: list[FamilyMemberInput] = Field(default_factory=list)


# --- Applications (Citizens NEVER pick subsidy amount!) ---
class ApplicationCreateRequest(BaseModel):
    family_id: int
    scheme_id: int
    as_draft: bool = False


class ApplicationVerifyRequest(BaseModel):
    documents_verified: Optional[bool] = None
    verification_result: str = Field(..., pattern="^(pending|verified|mismatch)$")
    decision_reason: Optional[str] = Field(None, max_length=1000)
    officer_remarks: Optional[str] = Field(None, max_length=1000)
    mismatch_reasons: list[str] = Field(default_factory=list)
    missing_documents: list[str] = Field(default_factory=list)
    approved_amount: Optional[float] = Field(None, ge=0)
    status_override: Optional[str] = None


# --- NAYANA Config ---
class NayanaConfigUpdateRequest(BaseModel):
    weights: dict[str, float]
    thresholds: dict[str, float]


# --- Scheme & Budgets ---
class SchemeRuleUpdateRequest(BaseModel):
    max_income_limit: Optional[float] = Field(None, ge=0)
    min_medical_expense: Optional[float] = Field(None, ge=0)
    requires_medical_need: Optional[bool] = None
    requires_disability: Optional[bool] = None
    min_dependents: Optional[int] = Field(None, ge=0)
    requires_document_verification: Optional[bool] = None
    min_assistance: Optional[float] = Field(None, ge=0)
    max_assistance: Optional[float] = Field(None, gt=0)
    is_active: Optional[bool] = None


class DistrictBudgetUpdateRequest(BaseModel):
    total_budget: float = Field(..., ge=0)
    reserved_contingency: float = Field(0.0, ge=0)
    fiscal_year: Optional[str] = None


class SchemeBudgetUpdateRequest(BaseModel):
    available_budget: float = Field(..., ge=0)
    min_assistance: float = Field(..., ge=0)
    max_assistance: float = Field(..., gt=0)
    max_beneficiaries: Optional[int] = Field(None, ge=1)


# --- Optimization ---
class OptimizationRunRequest(BaseModel):
    district: str = "West Godavari"
    scheme_id: Optional[int] = None
    budget_limit: Optional[float] = Field(None, gt=0)
    min_assistance: Optional[float] = Field(None, ge=0)
    max_assistance: Optional[float] = Field(None, gt=0)
    equity_alpha: float = Field(1.5, ge=0.5, le=4.0)
    selection_bonus: float = Field(2500.0, ge=0.0, le=50000.0)
    max_beneficiaries: Optional[int] = Field(None, ge=1)
    max_applicants: int = Field(5, ge=2, le=6)
    reps: int = Field(1, ge=1, le=3)
    maxiter: int = Field(50, ge=10, le=200)
    penalty_scale: float = Field(1.5, ge=0.5, le=5.0)


class AllocationReviewRequest(BaseModel):
    action: str = Field(..., pattern="^(approved|modified|rejected)$")
    final_approved_amount: Optional[float] = Field(None, ge=0)
    override_reason: str = Field(..., min_length=4, max_length=1000)


# --- Appeals ---
class AppealCreateRequest(BaseModel):
    application_id: int
    reason: str = Field(..., min_length=4, max_length=200)
    supporting_details: str = Field(..., min_length=10, max_length=2000)


class AppealResolveRequest(BaseModel):
    status: str = Field(..., pattern="^(under_review|upheld|dismissed|reassessment_requested)$")
    officer_notes: str = Field(..., min_length=4, max_length=1500)


# --- Public Eligibility Pre-Check ---
class EligibilityPreviewRequest(BaseModel):
    annual_income: Optional[float] = Field(None, ge=0)
    family_size: int = Field(4, ge=1, le=25)
    earning_members: int = Field(1, ge=0, le=20)
    dependents_count: int = Field(2, ge=0, le=20)
    children_count: int = Field(0, ge=0, le=15)
    elderly_dependents: int = Field(0, ge=0, le=15)
    single_earner: bool = True
    significant_responsibilities: bool = False
    ration_card_type: str = "white"
    monthly_medical_expenses: float = Field(0, ge=0)
    has_disability: bool = False
    disability_severity: str = "none"
    employment_status: str = "daily_wage"
    housing_condition: str = "semi_pucca"
    sanitation_access: bool = True
    existing_benefits: list[str] = Field(default_factory=list)

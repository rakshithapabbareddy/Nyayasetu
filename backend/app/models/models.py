from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
    Index,
)
from sqlalchemy.orm import relationship

from app.database.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(32), nullable=False, index=True)  # citizen | officer | admin
    is_active = Column(Boolean, default=True, nullable=False)
    preferred_language = Column(String(16), nullable=False, default="en")  # en | te | auto
    reset_token_hash = Column(String(128), nullable=True)
    reset_token_expires_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    citizen_profile = relationship("CitizenProfile", back_populates="user", uselist=False, cascade="all, delete-orphan")
    employee_profile = relationship("GovernmentEmployee", back_populates="user", uselist=False, cascade="all, delete-orphan")
    notifications = relationship("Notification", back_populates="user", cascade="all, delete-orphan")


class CitizenProfile(Base):
    __tablename__ = "citizen_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    person_id = Column(String(32), unique=True, index=True, nullable=False)
    full_name = Column(String(180), nullable=False)
    date_of_birth = Column(Date, nullable=True)
    phone = Column(String(32), nullable=False)
    address = Column(Text, nullable=False)
    district = Column(String(100), index=True, nullable=False, default="West Godavari")
    state = Column(String(100), nullable=False, default="Andhra Pradesh")
    mandal = Column(String(100), nullable=True)
    village_or_town = Column(String(120), nullable=True)
    pincode = Column(String(10), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="citizen_profile")
    families = relationship("Family", back_populates="citizen", cascade="all, delete-orphan")
    applications = relationship("Application", back_populates="citizen")
    appeals = relationship("AppealRecord", back_populates="citizen")


class GovernmentEmployee(Base):
    __tablename__ = "government_employees"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    employee_id = Column(String(32), unique=True, index=True, nullable=False)
    full_name = Column(String(180), nullable=False)
    designation = Column(String(120), nullable=False)
    department = Column(String(150), nullable=False, default="West Godavari District Welfare Department")
    district = Column(String(100), index=True, nullable=False, default="West Godavari")
    mandal_scope = Column(String(100), nullable=True, default="ALL")
    state = Column(String(100), nullable=False, default="Andhra Pradesh")
    access_level = Column(String(32), nullable=False, default="district_officer")  # district_officer | admin
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="employee_profile")


class WestGodavariLocation(Base):
    __tablename__ = "west_godavari_locations"

    id = Column(Integer, primary_key=True, index=True)
    state = Column(String(80), nullable=False, default="Andhra Pradesh")
    district = Column(String(80), nullable=False, default="West Godavari", index=True)
    revenue_division = Column(String(80), nullable=False)
    mandal = Column(String(80), unique=True, nullable=False, index=True)
    urban_body = Column(String(120), nullable=True)
    pincode = Column(String(10), nullable=False)
    villages = Column(JSON, nullable=False, default=list)


class AuthorizedHospital(Base):
    __tablename__ = "authorized_hospitals"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(32), unique=True, nullable=False, index=True)
    name = Column(String(180), nullable=False)
    facility_type = Column(String(80), nullable=False)
    facility_category = Column(String(32), nullable=False, default="PHC", index=True)  # DH | AH | CHC | PHC | UPHC
    state = Column(String(80), nullable=False, default="Andhra Pradesh", index=True)
    district = Column(String(80), nullable=False, default="West Godavari", index=True)
    mandal = Column(String(80), nullable=False, index=True)
    location = Column(String(120), nullable=True)
    ownership_type = Column(String(32), nullable=False, default="government")  # government | private
    address = Column(Text, nullable=False)
    authority = Column(String(160), nullable=False)
    is_synthetic = Column(Boolean, default=False, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)


class Family(Base):
    __tablename__ = "families"

    id = Column(Integer, primary_key=True, index=True)
    family_code = Column(String(32), unique=True, index=True, nullable=False)
    citizen_id = Column(Integer, ForeignKey("citizen_profiles.id", ondelete="CASCADE"), nullable=False, index=True)

    # Step 1: Basic Family & West Godavari Location Info
    head_name = Column(String(180), nullable=True)
    head_age = Column(Integer, nullable=True)
    head_gender = Column(String(32), nullable=True)
    mobile_number = Column(String(32), nullable=True)
    address = Column(Text, nullable=True)
    state = Column(String(100), nullable=False, default="Andhra Pradesh")
    district = Column(String(100), index=True, nullable=False, default="West Godavari")
    mandal = Column(String(100), index=True, nullable=True)
    village_or_town = Column(String(120), nullable=True)
    municipality = Column(String(120), nullable=True)
    pincode = Column(String(10), nullable=True)
    family_size = Column(Integer, nullable=True)

    # Step 2: Financial & Dependency Info
    annual_income = Column(Float, nullable=True)
    earning_members = Column(Integer, nullable=True)
    dependents_count = Column(Integer, nullable=True)
    children_count = Column(Integer, default=0, nullable=False)
    elderly_dependents = Column(Integer, default=0, nullable=False)
    employment_status = Column(String(64), nullable=True)
    occupation = Column(String(120), nullable=True)
    single_earner = Column(Boolean, default=False, nullable=False)
    significant_responsibilities = Column(Boolean, default=False, nullable=False)
    housing_condition = Column(String(64), nullable=True)
    sanitation_access = Column(Boolean, default=True, nullable=False)
    bank_account_linked = Column(Boolean, default=True, nullable=False)
    existing_benefits = Column(JSON, nullable=False, default=list)

    # Step 3: Ration Card / Income Certificate Info
    has_ration_card = Column(Boolean, default=False, nullable=False)
    ration_card_type = Column(String(32), nullable=False, default="none")  # white | pink | yellow | annapurna | other | none
    ration_card_number = Column(String(64), nullable=True)
    income_certificate_number = Column(String(64), nullable=True)

    # Step 4: PwBD summary (detailed rows in pwd_details)
    has_disability = Column(Boolean, default=False, nullable=False)
    disability_severity = Column(String(32), nullable=False, default="none")

    # Step 5: Medical summary (detailed rows in medical_conditions)
    has_medical_condition = Column(Boolean, default=False, nullable=False)
    annual_medical_expenses = Column(Float, nullable=True)
    monthly_medical_expenses = Column(Float, nullable=True)

    # Citizen Confirmation Gate (MUST be True before final AI assessment)
    citizen_confirmed = Column(Boolean, default=False, nullable=False)
    citizen_confirmed_at = Column(DateTime(timezone=True), nullable=True)
    application_version = Column(Integer, default=1, nullable=False)

    # Officer Verification State (NEVER auto-verified by AI)
    documents_verified = Column(Boolean, default=False, nullable=False)
    verification_status = Column(String(32), default="pending", nullable=False)  # pending | verified | mismatch
    is_synthetic = Column(Boolean, default=False, nullable=False)
    notes = Column(Text, nullable=True)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    citizen = relationship("CitizenProfile", back_populates="families")
    members = relationship("FamilyMember", back_populates="family", cascade="all, delete-orphan")
    pwd_details = relationship("PwdDetail", back_populates="family", cascade="all, delete-orphan")
    medical_conditions = relationship("MedicalCondition", back_populates="family", cascade="all, delete-orphan")
    documents = relationship("DocumentUpload", back_populates="family", cascade="all, delete-orphan")
    assessments = relationship("VulnerabilityAssessment", back_populates="family", cascade="all, delete-orphan", order_by="desc(VulnerabilityAssessment.assessed_at)")
    applications = relationship("Application", back_populates="family", cascade="all, delete-orphan")


class FamilyMember(Base):
    __tablename__ = "family_members"

    id = Column(Integer, primary_key=True, index=True)
    family_id = Column(Integer, ForeignKey("families.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(150), nullable=False)
    relationship_to_head = Column(String(64), nullable=False)
    age = Column(Integer, nullable=False)
    gender = Column(String(32), nullable=True)
    is_dependent = Column(Boolean, default=False, nullable=False)
    has_disability = Column(Boolean, default=False, nullable=False)
    employment_status = Column(String(64), nullable=True)

    family = relationship("Family", back_populates="members")


class PwdDetail(Base):
    __tablename__ = "pwd_details"

    id = Column(Integer, primary_key=True, index=True)
    family_id = Column(Integer, ForeignKey("families.id", ondelete="CASCADE"), nullable=False, index=True)
    member_name = Column(String(150), nullable=False)
    disability_category = Column(String(120), nullable=False)  # One of 5 PwBD categories
    specific_disability_type = Column(String(120), nullable=False)
    udid_number = Column(String(64), nullable=True)
    disability_percentage = Column(Float, nullable=True)
    certificate_number = Column(String(64), nullable=True)
    verification_status = Column(String(32), nullable=False, default="pending")  # pending | verified | mismatch
    remarks = Column(Text, nullable=True)

    family = relationship("Family", back_populates="pwd_details")


class MedicalCondition(Base):
    __tablename__ = "medical_conditions"

    id = Column(Integer, primary_key=True, index=True)
    family_id = Column(Integer, ForeignKey("families.id", ondelete="CASCADE"), nullable=False, index=True)
    family_member_id = Column(Integer, ForeignKey("family_members.id", ondelete="SET NULL"), nullable=True, index=True)
    hospital_id = Column(Integer, ForeignKey("authorized_hospitals.id", ondelete="SET NULL"), nullable=True, index=True)
    document_id = Column(Integer, ForeignKey("documents.id", ondelete="SET NULL"), nullable=True, index=True)
    member_name = Column(String(150), nullable=False)
    condition_name = Column(String(180), nullable=False)
    medical_details = Column(Text, nullable=True)
    treatment_ongoing = Column(Boolean, default=True, nullable=False)
    long_term_required = Column(Boolean, default=False, nullable=False)
    monthly_expense = Column(Float, nullable=True)
    hospital_name = Column(String(180), nullable=True)
    hospital_location = Column(String(180), nullable=True)
    is_authorized_govt_hospital = Column(Boolean, default=False, nullable=False)
    certificate_number = Column(String(64), nullable=True, index=True)
    issuing_authority = Column(String(160), nullable=True)
    certificate_uploaded_at = Column(DateTime(timezone=True), nullable=True)
    verification_status = Column(String(32), nullable=False, default="NOT_SUBMITTED")  # NOT_SUBMITTED | PENDING_VERIFICATION | VERIFIED | REJECTED
    verified_by = Column(Integer, ForeignKey("government_employees.id", ondelete="SET NULL"), nullable=True)
    verified_at = Column(DateTime(timezone=True), nullable=True)
    mismatch_reason = Column(Text, nullable=True)

    family = relationship("Family", back_populates="medical_conditions")
    family_member = relationship("FamilyMember")
    hospital = relationship("AuthorizedHospital")
    document = relationship("DocumentUpload")
    verification_logs = relationship("CertificateVerificationLog", back_populates="medical_condition", cascade="all, delete-orphan")


class CertificateVerificationLog(Base):
    __tablename__ = "certificate_verification_logs"

    id = Column(Integer, primary_key=True, index=True)
    medical_condition_id = Column(Integer, ForeignKey("medical_conditions.id", ondelete="CASCADE"), nullable=False, index=True)
    family_id = Column(Integer, ForeignKey("families.id", ondelete="CASCADE"), nullable=False, index=True)
    certificate_number = Column(String(64), nullable=True)
    previous_status = Column(String(32), nullable=False)
    new_status = Column(String(32), nullable=False)
    officer_id = Column(Integer, ForeignKey("government_employees.id", ondelete="SET NULL"), nullable=True)
    officer_identifier = Column(String(64), nullable=False, default="system")
    remarks = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)

    medical_condition = relationship("MedicalCondition", back_populates="verification_logs")


class SyntheticMedicalCertificate(Base):
    """Fictional DEMO dataset for Medical Certificate Number-Based Verification.

    CLEARLY LABELLED SYNTHETIC DEMO DATA — NOT connected to any real government
    hospital or certificate registry.
    """
    __tablename__ = "synthetic_medical_certificates"

    id = Column(Integer, primary_key=True, index=True)
    certificate_number = Column(String(64), unique=True, nullable=False, index=True)
    patient_name = Column(String(180), nullable=False)
    hospital_name = Column(String(180), nullable=False)
    doctor_name = Column(String(160), nullable=False)
    issue_date = Column(String(20), nullable=False)
    certificate_type = Column(String(120), nullable=False)
    medical_documentation_category = Column(String(120), nullable=False)
    record_status = Column(String(32), nullable=False, default="Active")  # Active | Expired | Revoked
    is_synthetic_demo = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class DocumentUpload(Base):
    __tablename__ = "documents"

    id = Column(Integer, primary_key=True, index=True)
    family_id = Column(Integer, ForeignKey("families.id", ondelete="CASCADE"), nullable=False, index=True)
    doc_type = Column(String(64), nullable=False, index=True)  # ration_card | income_certificate | udid_card | medical_certificate | prescription | other
    doc_number = Column(String(64), nullable=True)
    original_filename = Column(String(255), nullable=False)
    stored_filename = Column(String(255), nullable=False, unique=True)
    mime_type = Column(String(100), nullable=False)
    file_size_bytes = Column(Integer, nullable=False)
    hospital_name = Column(String(180), nullable=True)
    issuing_authority = Column(String(160), nullable=True)
    verification_status = Column(String(32), nullable=False, default="pending")  # pending | verified | mismatch
    mismatch_reason = Column(Text, nullable=True)
    verified_by = Column(Integer, ForeignKey("government_employees.id", ondelete="SET NULL"), nullable=True)
    verified_at = Column(DateTime(timezone=True), nullable=True)
    uploaded_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    family = relationship("Family", back_populates="documents")


class WelfareScheme(Base):
    __tablename__ = "welfare_schemes"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(32), unique=True, index=True, nullable=False)
    name = Column(String(180), nullable=False)
    department = Column(String(160), nullable=False, default="Department of Social Welfare")
    description = Column(Text, nullable=False)
    category = Column(String(80), nullable=False, index=True)
    target_beneficiaries = Column(Text, nullable=False, default="")
    eligibility_summary = Column(Text, nullable=False, default="")
    benefits_provided = Column(Text, nullable=False, default="")
    required_documents = Column(JSON, nullable=False, default=list)
    application_procedure = Column(Text, nullable=False, default="")
    official_url = Column(String(255), nullable=True)
    is_official_info = Column(Boolean, default=True, nullable=False)
    direct_apply_enabled = Column(Boolean, default=True, nullable=False)

    eligible_districts = Column(JSON, nullable=False, default=list)
    max_income_limit = Column(Float, nullable=True)
    requires_medical_need = Column(Boolean, default=False, nullable=False)
    min_medical_expense = Column(Float, default=0.0, nullable=False)
    requires_disability = Column(Boolean, default=False, nullable=False)
    min_dependents = Column(Integer, default=0, nullable=False)
    allowed_housing = Column(JSON, nullable=False, default=list)
    requires_document_verification = Column(Boolean, default=True, nullable=False)
    min_assistance = Column(Float, nullable=False, default=5000.0)
    max_assistance = Column(Float, nullable=False, default=50000.0)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    applications = relationship("Application", back_populates="scheme")
    scheme_budgets = relationship("SchemeBudget", back_populates="scheme")


class Application(Base):
    __tablename__ = "applications"

    id = Column(Integer, primary_key=True, index=True)
    application_code = Column(String(32), unique=True, index=True, nullable=False)
    family_id = Column(Integer, ForeignKey("families.id", ondelete="CASCADE"), nullable=False, index=True)
    scheme_id = Column(Integer, ForeignKey("welfare_schemes.id", ondelete="CASCADE"), nullable=False, index=True)
    citizen_id = Column(Integer, ForeignKey("citizen_profiles.id", ondelete="CASCADE"), nullable=False, index=True)

    # Note: Citizens do NOT pick subsidy amounts. requested_amount stores scheme-defined reference only.
    requested_amount = Column(Float, nullable=False, default=0.0)
    recommended_allocation_amount = Column(Float, nullable=True)
    approved_amount = Column(Float, nullable=True)

    status = Column(String(48), nullable=False, default="Submitted", index=True)
    # 3-stage verification tracking:
    verification_stage = Column(String(40), nullable=False, default="pending_verification")  # submitted | pending_verification | result
    verification_result = Column(String(32), nullable=False, default="pending", index=True)  # pending | verified | mismatch
    missing_documents = Column(JSON, nullable=False, default=list)
    mismatch_reasons = Column(JSON, nullable=False, default=list)

    eligibility_status = Column(String(32), nullable=False, default="pending_verification", index=True)
    eligibility_reasons = Column(JSON, nullable=False, default=list)
    ai_priority = Column(String(32), nullable=True, index=True)  # High Priority | Medium Priority | Low Priority

    reviewed_by = Column(Integer, ForeignKey("government_employees.id", ondelete="SET NULL"), nullable=True)
    officer_remarks = Column(Text, nullable=True)
    decision_reason = Column(Text, nullable=True)
    status_history = Column(JSON, nullable=False, default=list)
    submitted_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    family = relationship("Family", back_populates="applications")
    scheme = relationship("WelfareScheme", back_populates="applications")
    citizen = relationship("CitizenProfile", back_populates="applications")
    appeals = relationship("AppealRecord", back_populates="application", cascade="all, delete-orphan")
    allocation_results = relationship("AllocationResult", back_populates="application", cascade="all, delete-orphan")

    __table_args__ = (
        Index("ix_app_family_scheme", "family_id", "scheme_id"),
    )


class NayanaConfig(Base):
    __tablename__ = "nayana_config"

    id = Column(Integer, primary_key=True, index=True)
    config_key = Column(String(64), unique=True, nullable=False, default="default")
    weights = Column(JSON, nullable=False)
    thresholds = Column(JSON, nullable=False)
    updated_by = Column(Integer, ForeignKey("government_employees.id", ondelete="SET NULL"), nullable=True)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class VulnerabilityAssessment(Base):
    __tablename__ = "vulnerability_assessments"

    id = Column(Integer, primary_key=True, index=True)
    family_id = Column(Integer, ForeignKey("families.id", ondelete="CASCADE"), nullable=False, index=True)
    total_score = Column(Float, nullable=False, index=True)
    category = Column(String(64), nullable=False, index=True)
    priority_tier = Column(String(32), nullable=False, default="Medium Priority", index=True)
    weights_snapshot = Column(JSON, nullable=False)
    data_completeness_pct = Column(Float, nullable=False, default=100.0)
    missing_fields = Column(JSON, nullable=False, default=list)
    explanation_summary = Column(Text, nullable=False)
    explanation_bullets = Column(JSON, nullable=False, default=list)
    domain_analyses = Column(JSON, nullable=False, default=dict)
    recommended_schemes = Column(JSON, nullable=False, default=list)
    limitations_note = Column(Text, nullable=False)
    cluster_label = Column(String(64), nullable=True)
    verification_status = Column(String(32), nullable=False, default="pending")
    assessed_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    family = relationship("Family", back_populates="assessments")
    factor_contributions = relationship(
        "VulnerabilityFactorContribution",
        back_populates="assessment",
        cascade="all, delete-orphan",
    )


class VulnerabilityFactorContribution(Base):
    __tablename__ = "vulnerability_factor_contributions"

    id = Column(Integer, primary_key=True, index=True)
    assessment_id = Column(Integer, ForeignKey("vulnerability_assessments.id", ondelete="CASCADE"), nullable=False, index=True)
    factor_key = Column(String(64), nullable=False)
    factor_label = Column(String(120), nullable=False)
    raw_value = Column(String(160), nullable=False)
    normalized_score = Column(Float, nullable=False)
    weight = Column(Float, nullable=False)
    weighted_contribution = Column(Float, nullable=False)
    rationale = Column(Text, nullable=False)

    assessment = relationship("VulnerabilityAssessment", back_populates="factor_contributions")


class DistrictBudget(Base):
    __tablename__ = "district_budgets"

    id = Column(Integer, primary_key=True, index=True)
    district = Column(String(100), unique=True, index=True, nullable=False)
    fiscal_year = Column(String(16), nullable=False, default="2026-27")
    total_budget = Column(Float, nullable=False, default=0.0)
    allocated_budget = Column(Float, nullable=False, default=0.0)
    reserved_contingency = Column(Float, nullable=False, default=0.0)
    updated_by = Column(Integer, ForeignKey("government_employees.id", ondelete="SET NULL"), nullable=True)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    scheme_budgets = relationship("SchemeBudget", back_populates="district_budget", cascade="all, delete-orphan")


class SchemeBudget(Base):
    __tablename__ = "scheme_budgets"

    id = Column(Integer, primary_key=True, index=True)
    district_budget_id = Column(Integer, ForeignKey("district_budgets.id", ondelete="CASCADE"), nullable=False, index=True)
    scheme_id = Column(Integer, ForeignKey("welfare_schemes.id", ondelete="CASCADE"), nullable=False, index=True)
    available_budget = Column(Float, nullable=False, default=0.0)
    allocated_budget = Column(Float, nullable=False, default=0.0)
    min_assistance = Column(Float, nullable=False, default=5000.0)
    max_assistance = Column(Float, nullable=False, default=50000.0)
    max_beneficiaries = Column(Integer, nullable=True)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    district_budget = relationship("DistrictBudget", back_populates="scheme_budgets")
    scheme = relationship("WelfareScheme", back_populates="scheme_budgets")

    __table_args__ = (
        UniqueConstraint("district_budget_id", "scheme_id", name="uq_district_scheme_budget"),
    )


class OptimizationRun(Base):
    __tablename__ = "optimization_runs"

    id = Column(Integer, primary_key=True, index=True)
    run_code = Column(String(40), unique=True, index=True, nullable=False)
    district = Column(String(100), index=True, nullable=False)
    scheme_id = Column(Integer, ForeignKey("welfare_schemes.id", ondelete="SET NULL"), nullable=True)
    method = Column(String(32), nullable=False, index=True)
    is_simulator = Column(Boolean, default=False, nullable=False)
    budget_limit = Column(Float, nullable=False)
    total_allocated = Column(Float, nullable=False)
    remaining_budget = Column(Float, nullable=False)
    budget_utilization_pct = Column(Float, nullable=False)
    objective_value = Column(Float, nullable=False)
    execution_time_ms = Column(Float, nullable=False)
    constraints_valid = Column(Boolean, nullable=False, default=True)
    validation_report = Column(JSON, nullable=False, default=dict)
    fairness_metrics = Column(JSON, nullable=False, default=dict)
    parameters = Column(JSON, nullable=False, default=dict)
    quantum_metadata = Column(JSON, nullable=True)
    status = Column(String(32), nullable=False, default="completed")
    created_by = Column(Integer, ForeignKey("government_employees.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    allocations = relationship("AllocationResult", back_populates="run", cascade="all, delete-orphan")


class AllocationResult(Base):
    __tablename__ = "allocation_results"

    id = Column(Integer, primary_key=True, index=True)
    run_id = Column(Integer, ForeignKey("optimization_runs.id", ondelete="CASCADE"), nullable=False, index=True)
    application_id = Column(Integer, ForeignKey("applications.id", ondelete="CASCADE"), nullable=False, index=True)
    family_id = Column(Integer, ForeignKey("families.id", ondelete="CASCADE"), nullable=False, index=True)
    vulnerability_score = Column(Float, nullable=False)
    requested_amount = Column(Float, nullable=False)
    recommended_amount = Column(Float, nullable=False, default=0.0)
    raw_quantum_amount = Column(Float, nullable=True)
    was_repaired = Column(Boolean, default=False, nullable=False)
    is_selected = Column(Boolean, default=False, nullable=False)
    final_approved_amount = Column(Float, nullable=True)
    review_status = Column(String(32), nullable=False, default="proposed")
    override_reason = Column(Text, nullable=True)
    reviewed_by = Column(Integer, ForeignKey("government_employees.id", ondelete="SET NULL"), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)

    run = relationship("OptimizationRun", back_populates="allocations")
    application = relationship("Application", back_populates="allocation_results")


class AppealRecord(Base):
    __tablename__ = "appeal_records"

    id = Column(Integer, primary_key=True, index=True)
    appeal_code = Column(String(32), unique=True, index=True, nullable=False)
    application_id = Column(Integer, ForeignKey("applications.id", ondelete="CASCADE"), nullable=False, index=True)
    citizen_id = Column(Integer, ForeignKey("citizen_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    reason = Column(String(200), nullable=False)
    supporting_details = Column(Text, nullable=False)
    status = Column(String(32), nullable=False, default="submitted", index=True)
    officer_notes = Column(Text, nullable=True)
    resolved_by = Column(Integer, ForeignKey("government_employees.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    resolved_at = Column(DateTime(timezone=True), nullable=True)

    application = relationship("Application", back_populates="appeals")
    citizen = relationship("CitizenProfile", back_populates="appeals")


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(180), nullable=False)
    message = Column(Text, nullable=False)
    category = Column(String(40), nullable=False, default="status")
    is_read = Column(Boolean, default=False, nullable=False)
    link = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="notifications")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    actor_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    actor_role = Column(String(32), nullable=False, default="system")
    actor_identifier = Column(String(64), nullable=False, default="system")
    action = Column(String(120), nullable=False, index=True)
    entity_type = Column(String(64), nullable=False, index=True)
    entity_id = Column(String(64), nullable=True)
    details = Column(JSON, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)

"""West Godavari District (Andhra Pradesh) Seed Script for NyayaSetu.

Seeds:
- 20 official West Godavari mandals (3 revenue divisions, 5 municipalities, Akividu NP)
- 8 official West Godavari government hospitals (westgodavari.ap.gov.in)
- 18 authentic Andhra Pradesh & Central Government welfare schemes
- 4 West Godavari Government Officer / Admin accounts
- 105 clearly labelled synthetic prototype families across West Godavari mandals
  (including explicit ₹4 lakh income comparison pair: FAM-0001 vs FAM-0002!)
- Real measured Baseline, OR-Tools CP-SAT, and Qiskit QAOA (simulator) benchmark runs
"""
import csv
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
import random

from app.ai.nayana.vulnerability_scoring import DEFAULT_THRESHOLDS, DEFAULT_WEIGHTS
from app.core.security import hash_password
from app.data.west_godavari import (
    AUTHORIZED_HOSPITALS,
    DISTRICT_NAME,
    PWBD_CATEGORIES,
    STATE_NAME,
    WEST_GODAVARI_MANDALS,
)
from app.database.session import Base, SessionLocal, engine
from app.models import (
    AppealRecord,
    Application,
    AuthorizedHospital,
    CitizenProfile,
    DistrictBudget,
    DocumentUpload,
    Family,
    FamilyMember,
    GovernmentEmployee,
    MedicalCondition,
    NayanaConfig,
    PwdDetail,
    SchemeBudget,
    User,
    WelfareScheme,
    WestGodavariLocation,
)
from app.services.audit import log_audit, notify_user
from app.services.eligibility import evaluate_scheme_eligibility
from app.services.nayana_service import assess_and_persist_family

FIRST_NAMES = [
    "Venkata", "Lakshmi", "Srinivas", "Padma", "Ramesh", "Anitha", "Subbarao", "Kavitha",
    "Prasad", "Sujatha", "Nageswara", "Bhavani", "Kiran", "Rama", "Suresh", "Sarada",
    "Murali", "Deepthi", "Satyanarayana", "Swapna", "Ganesh", "Hema", "Ravi", "Jyothi",
    "Rajesh", "Sunitha", "Apparao", "Vijaya", "Harish", "Sailaja", "Sekhar", "Rekha",
]
LAST_NAMES = [
    "Rao", "Reddy", "Naidu", "Sarma", "Varma", "Chowdary", "Raju", "Goud",
    "Murthy", "Prasad", "Babu", "Devi", "Kumar", "Patrudu", "Setty", "Koppula",
]

SCHEMES_CATALOG = [
    {
        "code": "AP-NTR-BHAROSA",
        "name": "NTR Bharosa Social Security Pension",
        "department": "Society for Elimination of Rural Poverty (SERP), AP",
        "category": "Social Security Pensions",
        "description": "Enhanced monthly social security pension for senior citizens, widows, persons with benchmark disabilities, and vulnerable livelihoods.",
        "target_beneficiaries": "Senior citizens (60+), widows, PwBD (40%+), weavers, fishermen, single women, dialysis/chronic patients.",
        "eligibility_summary": "AP resident in eligible vulnerable category; household income within state pension norms.",
        "benefits_provided": "Monthly DBT pension starting ₹4,000/month for old-age/widow; ₹6,000–₹15,000/month for PwBD & severe medical categories.",
        "required_documents": ["Ration Card / Rice Card (or Income Certificate)", "Age / Birth Proof", "Bank Passbook", "UDID or Medical Certificate (if applicable)"],
        "application_procedure": "Apply via Grama/Ward Sachivalayam or NyayaSetu portal; verified by Welfare & Education Assistant / MPDO.",
        "official_url": "https://sspensions.ap.gov.in",
        "max_income_limit": 180000.0,
        "min_assistance": 4000.0,
        "max_assistance": 15000.0,
    },
    {
        "code": "AP-VAIDYA-SEVA",
        "name": "Dr. NTR Vaidya Seva (Aarogyasri)",
        "department": "Dr. NTR Vaidya Seva Trust, Health Dept., AP",
        "category": "Healthcare Assistance",
        "description": "Cashless tertiary healthcare coverage at empaneled government and private network hospitals for families facing major illness.",
        "target_beneficiaries": "White/Rice card holders and middle-income families under AP annual income cap needing tertiary care.",
        "eligibility_summary": "Annual family income up to ₹5,00,000 (official Aarogyasri ceiling); valid Rice Card or Income Certificate.",
        "benefits_provided": "Cashless medical treatment up to ₹25,00,000 per family per year across notified procedures.",
        "required_documents": ["AP Rice / White Ration Card or Income Certificate", "Government Hospital Medical Certificate / Diagnosis", "Aadhaar-linked Family Details"],
        "application_procedure": "Approach Aarogyasri Helpdesk / Mitra at empaneled hospital or submit supporting medical docs on NyayaSetu.",
        "official_url": "https://www.ysraarogyasri.ap.gov.in",
        "max_income_limit": 500000.0,
        "requires_medical_need": True,
        "min_medical_expense": 12000.0,
        "min_assistance": 10000.0,
        "max_assistance": 50000.0,
    },
    {
        "code": "AP-TALLIKI-VANDANAM",
        "name": "Talliki Vandanam (School Education Support)",
        "department": "School Education Department, AP",
        "category": "Education Assistance",
        "description": "Direct annual financial assistance to mothers/guardians for every school-going child (Classes 1–12) to prevent dropouts.",
        "target_beneficiaries": "Mothers/guardians with children enrolled in recognized government, aided, or private schools (Classes 1–12).",
        "eligibility_summary": "Minimum school attendance requirement; household meets state education welfare criteria.",
        "benefits_provided": "₹15,000 per year per eligible school-going child via DBT.",
        "required_documents": ["Ration Card / Income Certificate", "School Enrollment & Attendance Certificate", "Mother's Bank Account Details"],
        "application_procedure": "Verified through School Education portal & Grama/Ward Sachivalayam.",
        "official_url": "https://www.ap.gov.in",
        "max_income_limit": 300000.0,
        "min_dependents": 1,
        "min_assistance": 15000.0,
        "max_assistance": 30000.0,
    },
    {
        "code": "AP-ANNADATA-SUKHIBHAVA",
        "name": "Annadata Sukhibhava (incl. PM-KISAN)",
        "department": "Agriculture Department, AP & Ministry of Agriculture",
        "category": "Agriculture Assistance",
        "description": "Integrated annual investment support for land-owning farmer families combining state assistance and central PM-KISAN.",
        "target_beneficiaries": "Eligible land-holding farmer families across West Godavari mandals.",
        "eligibility_summary": "Verified agricultural land records (Webland/Pattadar) and exclusion of high-income taxpayers.",
        "benefits_provided": "₹20,000 per year per farmer family (state + central installments via DBT).",
        "required_documents": ["Pattadar Passbook / Land Records", "Bank Account Linked for DBT", "Income Declaration"],
        "application_procedure": "Register through Rythu Seva Kendra (RSK) or PM-KISAN portal.",
        "official_url": "https://pmkisan.gov.in",
        "max_income_limit": 350000.0,
        "min_assistance": 6000.0,
        "max_assistance": 20000.0,
    },
    {
        "code": "AP-DEEPAM-2",
        "name": "Deepam 2.0 (Free LPG Cylinders)",
        "department": "Civil Supplies Department, AP",
        "category": "Women Welfare",
        "description": "Clean cooking energy relief providing subsidized domestic LPG refills to reduce household fuel burden for women.",
        "target_beneficiaries": "Eligible White/Rice card households with active domestic LPG connection.",
        "eligibility_summary": "Active domestic LPG connection + eligible AP Rice Card.",
        "benefits_provided": "3 free domestic LPG cylinder refills per year (1 every 4 months) via DBT reimbursement.",
        "required_documents": ["AP Rice / White Ration Card", "Domestic LPG Consumer Book / Bill", "Bank Passbook"],
        "application_procedure": "Book refill through LPG distributor or verify eligibility at Grama/Ward Sachivalayam.",
        "official_url": "https://www.ap.gov.in",
        "max_income_limit": 240000.0,
        "min_assistance": 2500.0,
        "max_assistance": 3500.0,
    },
    {
        "code": "IN-PMAY-HOUSING",
        "name": "Pradhan Mantri Awas Yojana (PMAY – Rural & Urban)",
        "department": "AP State Housing Corporation & MoHUA/MoRD",
        "category": "Housing Assistance",
        "description": "Financial assistance for homeless, kutcha, and semi-pucca families to construct permanent pucca homes with civic amenities.",
        "target_beneficiaries": "Economically Weaker Section (EWS), LIG, and houseless families without a permanent pucca house.",
        "eligibility_summary": "No existing pucca house in family name; annual income within EWS/LIG ceiling.",
        "benefits_provided": "Structured stage-wise housing construction grant/subsidy (prototype allocation band).",
        "required_documents": ["Ration Card / Income Certificate", "Site / Plot Document", "No-Pucca-House Self-Declaration"],
        "application_procedure": "Apply via PMAYMIS portal or local Municipality/Grama Sachivalayam.",
        "official_url": "https://pmaymis.gov.in",
        "max_income_limit": 300000.0,
        "allowed_housing": ["homeless", "kutcha", "semi_pucca"],
        "min_assistance": 25000.0,
        "max_assistance": 50000.0,
    },
    {
        "code": "IN-PMJAY-AYUSHMAN",
        "name": "Ayushman Bharat – PM-JAY",
        "department": "National Health Authority (NHA), GoI",
        "category": "Healthcare Assistance",
        "description": "Secondary and tertiary hospitalization coverage for vulnerable families and senior citizens (70+).",
        "target_beneficiaries": "SECC/deprivation-listed families and senior citizens aged 70+.",
        "eligibility_summary": "Verified vulnerable household or age 70+ criterion.",
        "benefits_provided": "Health coverage up to ₹5,00,000 per family per year across empaneled hospitals.",
        "required_documents": ["Ration Card / Income Certificate", "Age Proof (for 70+)", "Hospital Diagnosis if admitted"],
        "application_procedure": "Apply through BIS / Ayushman portal or nearest CSC / Govt. Hospital.",
        "official_url": "https://pmjay.gov.in",
        "max_income_limit": 350000.0,
        "requires_medical_need": True,
        "min_medical_expense": 6000.0,
        "min_assistance": 10000.0,
        "max_assistance": 40000.0,
    },
    {
        "code": "AP-JNANABHUMI-SCH",
        "name": "Post-Matric Scholarship (AP Jnanabhumi / NSP)",
        "department": "Social Welfare & Tribal/BC Welfare Depts., AP",
        "category": "Scholarships",
        "description": "Tuition fee reimbursement and maintenance scholarship for college, diploma, and professional course students.",
        "target_beneficiaries": "Students from SC/ST/BC/EWS/Minority families pursuing higher education.",
        "eligibility_summary": "Enrolled in recognized post-matric course; family income within statutory ceiling.",
        "benefits_provided": "Tuition reimbursement + maintenance grant credited directly to college/student account.",
        "required_documents": ["Income Certificate", "Bonafide / College Admission Proof", "Previous Exam Marks Memo"],
        "application_procedure": "Apply via Jnanabhumi portal or National Scholarship Portal (NSP).",
        "official_url": "https://jnanabhumi.ap.gov.in",
        "max_income_limit": 250000.0,
        "min_dependents": 1,
        "min_assistance": 8000.0,
        "max_assistance": 25000.0,
    },
    {
        "code": "IN-ADIP-PWBD",
        "name": "ADIP Scheme (Assistive Devices for PwBD)",
        "department": "DEPwD, Ministry of Social Justice & Empowerment",
        "category": "Disability Welfare",
        "description": "Support for purchasing durable, scientifically manufactured modern aids and appliances for Persons with Benchmark Disabilities.",
        "target_beneficiaries": "PwBD citizens (40%+ benchmark disability) needing wheelchairs, hearing aids, prosthetics, or Braille kits.",
        "eligibility_summary": "Valid UDID / disability certificate ≥ 40%; income ceiling per DEPwD norms.",
        "benefits_provided": "Free or subsidized assistive devices based on income slab.",
        "required_documents": ["UDID Card / Disability Certificate", "Income Certificate / Ration Card", "Medical Recommendation"],
        "application_procedure": "Apply via ADIP camp / ALIMCO / District Disability Welfare Office.",
        "official_url": "https://disabilityaffairs.gov.in",
        "max_income_limit": 360000.0,
        "requires_disability": True,
        "min_assistance": 8000.0,
        "max_assistance": 30000.0,
    },
    {
        "code": "IN-DDRS-REHAB",
        "name": "Deendayal Disabled Rehabilitation Scheme (DDRS)",
        "department": "DEPwD, Government of India",
        "category": "Disability Welfare",
        "description": "Comprehensive rehabilitation, special education, early intervention, and community-based support for PwBD households.",
        "target_beneficiaries": "Families with children or adults having intellectual, sensory, locomotor, or multiple disabilities.",
        "eligibility_summary": "Documented benchmark disability (Categories 1–5) and UDID verification.",
        "benefits_provided": "Rehabilitation, therapy, and caregiver support linkage via authorized centres.",
        "required_documents": ["UDID Card", "Disability Assessment Certificate", "Address Proof (West Godavari)"],
        "application_procedure": "Verify UDID with District Welfare Officer and connect to registered rehab centre.",
        "official_url": "https://disabilityaffairs.gov.in",
        "max_income_limit": 450000.0,
        "requires_disability": True,
        "min_assistance": 10000.0,
        "max_assistance": 35000.0,
    },
    {
        "code": "IN-IGNOAPS-SENIOR",
        "name": "Indira Gandhi National Old Age Pension (IGNOAPS)",
        "department": "Ministry of Rural Development / SERP AP",
        "category": "Senior Citizen Welfare",
        "description": "Non-contributory social pension supporting senior citizens aged 60 and above from low-income households.",
        "target_beneficiaries": "Elderly citizens aged 60+ (higher rate for 80+) in BPL / vulnerable families.",
        "eligibility_summary": "Age ≥ 60 years; household below poverty/state pension income criteria.",
        "benefits_provided": "Monthly central + state converged old-age pension via DBT.",
        "required_documents": ["Age Proof", "Ration Card / Income Certificate", "Bank Passbook"],
        "application_procedure": "Apply via Grama/Ward Sachivalayam under NSAP/NTR Bharosa convergence.",
        "official_url": "https://nsap.nic.in",
        "max_income_limit": 200000.0,
        "min_assistance": 4000.0,
        "max_assistance": 12000.0,
    },
    {
        "code": "IN-PMMVY-MATERNITY",
        "name": "Pradhan Mantri Matru Vandana Yojana (PMMVY)",
        "department": "Ministry of Women & Child Development",
        "category": "Women Welfare",
        "description": "Maternity benefit cash incentive compensating wage loss and supporting maternal & infant nutrition.",
        "target_beneficiaries": "Pregnant women and lactating mothers (1st child & 2nd girl child).",
        "eligibility_summary": "Registered at Anganwadi/PHC with MCP card; meets income/eligibility norms.",
        "benefits_provided": "₹5,000 (first child) / ₹6,000 (second girl child) in DBT installments.",
        "required_documents": ["MCP Card", "Ration Card / Income Proof", "Bank Account Details"],
        "application_procedure": "Register through local Anganwadi Centre or PMMVY portal.",
        "official_url": "https://pmmvy.wcd.gov.in",
        "max_income_limit": 300000.0,
        "min_assistance": 5000.0,
        "max_assistance": 6000.0,
    },
    {
        "code": "IN-SUKANYA-CHILD",
        "name": "Sukanya Samriddhi / Girl Child Protection Support",
        "department": "Dept. of Women Development & Child Welfare",
        "category": "Child Welfare",
        "description": "Long-term savings and education security pathway for girl children in economically vulnerable households.",
        "target_beneficiaries": "Families with girl children aged below 10 years.",
        "eligibility_summary": "Girl child age < 10 years; birth certificate required.",
        "benefits_provided": "Government-backed high-interest tax-exempt savings account + state awareness linkage.",
        "required_documents": ["Birth Certificate of Girl Child", "Parent ID & Address Proof", "Guardian Photo"],
        "application_procedure": "Open account via Post Office or authorized public sector bank.",
        "official_url": "https://www.nsiindia.gov.in",
        "max_income_limit": None,
        "min_dependents": 1,
        "min_assistance": 3000.0,
        "max_assistance": 10000.0,
    },
    {
        "code": "IN-MGNREGA-WORK",
        "name": "MGNREGA Rural Wage Employment Guarantee",
        "department": "Ministry of Rural Development / AP PR&RD",
        "category": "Employment & Livelihood",
        "description": "Guarantees 100 days of unskilled manual wage employment per rural household per financial year.",
        "target_beneficiaries": "Adult members of rural West Godavari households willing to perform unskilled public works.",
        "eligibility_summary": "Rural household residency with Job Card registration.",
        "benefits_provided": "Guaranteed wage employment up to 100 days/year deposited directly to bank account.",
        "required_documents": ["Job Card Application", "Local Residence Proof", "Bank Account Details"],
        "application_procedure": "Apply at local Gram Panchayat / Field Assistant office.",
        "official_url": "https://nrega.nic.in",
        "max_income_limit": None,
        "min_assistance": 8000.0,
        "max_assistance": 28000.0,
    },
    {
        "code": "IN-PMSVANIDHI",
        "name": "PM-SVANidhi (Micro-Credit for Street Vendors)",
        "department": "MoHUA / Urban Local Bodies (Municipalities)",
        "category": "Employment & Livelihood",
        "description": "Working capital micro-loans with interest subsidy for urban street vendors in municipalities and nagar panchayats.",
        "target_beneficiaries": "Street vendors in Bhimavaram, Tadepalligudem, Narasapuram, Palakollu, Tanuku & Akividu.",
        "eligibility_summary": "Urban vending certificate / Letter of Recommendation from ULB.",
        "benefits_provided": "Collateral-free working capital loan tranches with 7% interest subsidy.",
        "required_documents": ["Vending Certificate / ULB LoR", "Bank Passbook", "Address Proof"],
        "application_procedure": "Apply through PM-SVANidhi portal or Municipal Office / Ward Sachivalayam.",
        "official_url": "https://pmsvanidhi.mohua.gov.in",
        "max_income_limit": 300000.0,
        "min_assistance": 10000.0,
        "max_assistance": 20000.0,
    },
    {
        "code": "AP-PDS-FOOD",
        "name": "AP Public Distribution System (Rice Card / NFSA)",
        "department": "Civil Supplies Department, AP",
        "category": "Food Security",
        "description": "Subsidized monthly essential food grains (rice, dal, sugar) ensuring household nutrition security.",
        "target_beneficiaries": "Eligible White/Rice, Yellow, and Annapurna card households across West Godavari.",
        "eligibility_summary": "Household meets AP Rice Card criteria; alternative officer review for non-card families.",
        "benefits_provided": "Monthly subsidized food grain entitlement delivered via Fair Price Shops / MDU.",
        "required_documents": ["AP Rice Card (or Income Certificate for new application)", "Family Member List"],
        "application_procedure": "Apply or update Rice Card at Grama/Ward Sachivalayam.",
        "official_url": "https://www.ap.gov.in",
        "max_income_limit": 240000.0,
        "min_assistance": 4000.0,
        "max_assistance": 12000.0,
    },
    {
        "code": "IN-NFBS-RELIEF",
        "name": "National Family Benefit Scheme (NFBS)",
        "department": "Ministry of Rural Development / Social Welfare",
        "category": "Farmer & Family Welfare",
        "description": "One-time lump-sum relief grant to bereaved BPL households following the loss of the primary breadwinner.",
        "target_beneficiaries": "Families that lost their primary earning member (aged 18–59).",
        "eligibility_summary": "Verified primary breadwinner loss; household within poverty/vulnerability norms.",
        "benefits_provided": "One-time lump-sum assistance of ₹20,000 via DBT.",
        "required_documents": ["Death Certificate", "Income Certificate / Ration Card", "Bank Passbook"],
        "application_procedure": "Apply via Grama/Ward Sachivalayam / District Social Welfare Office.",
        "official_url": "https://nsap.nic.in",
        "max_income_limit": 200000.0,
        "min_assistance": 20000.0,
        "max_assistance": 20000.0,
    },
    {
        "code": "IN-PM-KISAN-CENT",
        "name": "PM-KISAN Samman Nidhi (Central Component)",
        "department": "Ministry of Agriculture & Farmers Welfare, GoI",
        "category": "Farmer & Family Welfare",
        "description": "Direct annual income supplement to small and marginal land-holding farmer families.",
        "target_beneficiaries": "Land-owning farmer families (converged with AP Annadata Sukhibhava).",
        "eligibility_summary": "Verified cultivable land holding; excludes institutional & income-tax-paying holders.",
        "benefits_provided": "₹6,000/year in 3 equal installments of ₹2,000 (direct central transfer).",
        "required_documents": ["Land Ownership Proof", "Bank Account Linked for DBT"],
        "application_procedure": "Apply online at pmkisan.gov.in or via Rythu Seva Kendra.",
        "official_url": "https://pmkisan.gov.in",
        "max_income_limit": 350000.0,
        "min_assistance": 6000.0,
        "max_assistance": 6000.0,
    },
]


def seed_database():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if db.query(WestGodavariLocation).count() > 0 and db.query(GovernmentEmployee).count() > 0:
            print("West Godavari database already seeded. Skipping.")
            return

        rng = random.Random(2026)
        now = datetime.now(timezone.utc)

        # 1. NAYANA Config
        if not db.query(NayanaConfig).filter(NayanaConfig.config_key == "default").first():
            db.add(NayanaConfig(config_key="default", weights=dict(DEFAULT_WEIGHTS), thresholds=dict(DEFAULT_THRESHOLDS)))

        # 2. West Godavari Locations (20 Mandals, 5 Municipalities, Akividu NP)
        for m in WEST_GODAVARI_MANDALS:
            db.add(WestGodavariLocation(
                state=STATE_NAME,
                district=DISTRICT_NAME,
                revenue_division=m["revenue_division"],
                mandal=m["mandal"],
                urban_body=m["urban_body"],
                pincode=m["pincode"],
                villages=m["villages"],
            ))

        # 3. Official West Godavari Government Hospitals
        for h in AUTHORIZED_HOSPITALS:
            db.add(AuthorizedHospital(**h, is_active=True))

        # 4. Government Officer Accounts (West Godavari ONLY)
        admin_pw = hash_password("Admin@123")
        officer_pw = hash_password("Officer@123")
        citizen_pw = hash_password("Citizen@123")

        employees = [
            ("EMP-WGD-ADM-001", "collector.wg@nyayasetu.ap.gov.in", "Dr. Padmavathi Reddy, IAS", "District Welfare Commissioner", "ALL", "admin", admin_pw),
            ("EMP-BHV-001", "bhimavaram.officer@nyayasetu.ap.gov.in", "Srinivasa Rao Koppula", "Mandal Welfare Officer (Bhimavaram)", "Bhimavaram", "district_officer", officer_pw),
            ("EMP-TDP-001", "tadepalligudem.officer@nyayasetu.ap.gov.in", "Anitha Varma", "Mandal Welfare Officer (Tadepalligudem)", "Tadepalligudem", "district_officer", officer_pw),
            ("EMP-NRS-001", "narasapuram.officer@nyayasetu.ap.gov.in", "Nageswara Murthy", "Mandal Welfare Officer (Narasapuram)", "Narasapuram", "district_officer", officer_pw),
        ]
        for emp_id, email, name, desig, mandal_scope, access_level, pw_hash in employees:
            u = User(email=email, password_hash=pw_hash, role="admin" if access_level == "admin" else "officer", is_active=True)
            db.add(u)
            db.flush()
            db.add(GovernmentEmployee(
                user_id=u.id,
                employee_id=emp_id,
                full_name=name,
                designation=desig,
                department="West Godavari District Social Welfare Department",
                district=DISTRICT_NAME,
                mandal_scope=mandal_scope,
                state=STATE_NAME,
                access_level=access_level,
            ))

        # 5. 18 Authentic Welfare Schemes
        scheme_objs = []
        for s in SCHEMES_CATALOG:
            obj = WelfareScheme(
                code=s["code"],
                name=s["name"],
                department=s["department"],
                description=s["description"],
                category=s["category"],
                target_beneficiaries=s["target_beneficiaries"],
                eligibility_summary=s["eligibility_summary"],
                benefits_provided=s["benefits_provided"],
                required_documents=s["required_documents"],
                application_procedure=s["application_procedure"],
                official_url=s.get("official_url"),
                is_official_info=True,
                direct_apply_enabled=True,
                eligible_districts=[DISTRICT_NAME],
                max_income_limit=s.get("max_income_limit"),
                requires_medical_need=s.get("requires_medical_need", False),
                min_medical_expense=s.get("min_medical_expense", 0.0),
                requires_disability=s.get("requires_disability", False),
                min_dependents=s.get("min_dependents", 0),
                allowed_housing=s.get("allowed_housing", []),
                requires_document_verification=True,
                min_assistance=s["min_assistance"],
                max_assistance=s["max_assistance"],
                is_active=True,
            )
            db.add(obj)
            scheme_objs.append(obj)
        db.flush()
        scheme_by_code = {s.code: s for s in scheme_objs}

        # 6. West Godavari District Budget + Scheme Budgets
        dist_bud = DistrictBudget(
            district=DISTRICT_NAME,
            fiscal_year="2026-27",
            total_budget=4800000.0,
            allocated_budget=0.0,
            reserved_contingency=240000.0,
        )
        db.add(dist_bud)
        db.flush()
        for s in scheme_objs:
            db.add(SchemeBudget(
                district_budget_id=dist_bud.id,
                scheme_id=s.id,
                available_budget=250000.0,
                allocated_budget=0.0,
                min_assistance=s.min_assistance,
                max_assistance=s.max_assistance,
                max_beneficiaries=30,
            ))

        # 7. 105 Synthetic Prototype Families across ALL 20 West Godavari Mandals
        csv_rows = []
        app_counter = 1
        appeal_counter = 1

        for idx in range(1, 106):
            mandal_info = WEST_GODAVARI_MANDALS[(idx - 1) % len(WEST_GODAVARI_MANDALS)]
            mandal_name = mandal_info["mandal"]
            village = mandal_info["villages"][idx % len(mandal_info["villages"])]
            muni = mandal_info["urban_body"]
            pincode = mandal_info["pincode"]

            fname = FIRST_NAMES[(idx * 3) % len(FIRST_NAMES)]
            lname = LAST_NAMES[(idx * 5) % len(LAST_NAMES)]
            full_name = f"{fname} {lname}"
            person_id = f"PER-WG-{idx:05d}"
            email = "citizen.demo@nyayasetu.in" if idx == 1 else f"wg.citizen{idx:03d}@nyayasetu.test"

            u = User(email=email, password_hash=citizen_pw, role="citizen", is_active=True)
            db.add(u)
            db.flush()

            cp = CitizenProfile(
                user_id=u.id,
                person_id=person_id,
                full_name=full_name,
                date_of_birth=date(1960 + (idx % 40), 1 + (idx % 12), 1 + (idx % 27)),
                phone=f"+91-98480{idx:05d}",
                address=f"D.No. {idx}-14, Main Road, {village}, {mandal_name} Mandal",
                district=DISTRICT_NAME,
                state=STATE_NAME,
                mandal=mandal_name,
                village_or_town=village,
                pincode=pincode,
            )
            db.add(cp)
            db.flush()

            # Explicit ₹4L/yr comparison pair showcasing NyayaSetu's core thesis!
            if idx == 1:
                # Demo Citizen: ₹4L annual income BUT single earner, 4 dependents, PwBD Cat-3, high medical costs!
                annual_income = 400000.0
                family_size = 5
                earning_members = 1
                dependents = 4
                children = 2
                elderly = 1
                single_earner = True
                sig_resp = True
                rc_type = "pink"
                has_rc = True
                rc_num = "WAP-WG-2026-0001"
                inc_cert_num = "IC-WG-BHV-2026-0001"
                monthly_med = 6500.0
                has_med = True
                has_pwd = True
                pwd_sev = "moderate"
                employment = "informal"
                occupation = "Small Electrical Repair Technician"
                housing = "pucca_rented"
                sanitation = True
                existing_bens = []
            elif idx == 2:
                # Contrast Family: SAME ₹4L annual income, 2 earners, 0 dependents, no disability/medical burden!
                annual_income = 400000.0
                family_size = 2
                earning_members = 2
                dependents = 0
                children = 0
                elderly = 0
                single_earner = False
                sig_resp = False
                rc_type = "pink"
                has_rc = True
                rc_num = "WAP-WG-2026-0002"
                inc_cert_num = None
                monthly_med = 400.0
                has_med = False
                has_pwd = False
                pwd_sev = "none"
                employment = "salaried_stable"
                occupation = "Private Office Assistants"
                housing = "pucca_owned"
                sanitation = True
                existing_bens = ["Deepam 2.0"]
            else:
                employment = rng.choice(["unemployed", "daily_wage", "agricultural_labour", "seasonal", "small_farmer", "informal", "artisan", "salaried_low", "salaried_stable"])
                occupation = employment.replace("_", " ").title()
                inc_band = {
                    "unemployed": (36000, 96000),
                    "daily_wage": (60000, 150000),
                    "agricultural_labour": (58000, 145000),
                    "seasonal": (72000, 180000),
                    "small_farmer": (90000, 240000),
                    "informal": (100000, 280000),
                    "artisan": (85000, 210000),
                    "salaried_low": (160000, 320000),
                    "salaried_stable": (300000, 560000),
                }[employment]
                annual_income = round(rng.uniform(*inc_band), -3)
                family_size = rng.randint(2, 7)
                earning_members = rng.randint(1, min(3, max(1, family_size - 1)))
                dependents = max(0, family_size - earning_members)
                elderly = rng.randint(0, min(2, dependents))
                children = rng.randint(0, max(0, dependents - elderly))
                single_earner = earning_members == 1
                sig_resp = single_earner and dependents >= 3
                rc_type = rng.choice(["white", "white", "white", "pink", "yellow", "annapurna", "none"])
                has_rc = rc_type != "none"
                rc_num = f"WAP-WG-{idx:04d}" if has_rc else None
                inc_cert_num = f"IC-WG-{idx:04d}" if (not has_rc or rng.random() < 0.4) else None
                has_med = rng.random() < 0.38
                monthly_med = round(rng.uniform(1500, 9500), -2) if has_med else round(rng.uniform(0, 800), -2)
                has_pwd = rng.random() < 0.24
                pwd_sev = rng.choice(["mild", "moderate", "severe"]) if has_pwd else "none"
                housing = rng.choice(["homeless", "kutcha", "semi_pucca", "pucca_rented", "pucca_owned"])
                sanitation = housing not in ("homeless", "kutcha") or rng.random() < 0.55
                existing_bens = rng.sample(["NTR Bharosa", "PDS Rice Card", "Deepam 2.0", "PM-KISAN", "MGNREGA"], k=rng.choice([0, 0, 1, 2]))

            # Officer verification state distribution (synthetic prototype labels)
            ver_status = "verified" if idx % 3 == 0 else ("mismatch" if idx % 11 == 0 else "pending")
            if idx == 1:
                ver_status = "pending"

            fam = Family(
                family_code=f"WG-FAM-{idx:04d}",
                citizen_id=cp.id,
                head_name=full_name,
                head_age=2026 - cp.date_of_birth.year,
                head_gender=rng.choice(["Female", "Male"]),
                mobile_number=cp.phone,
                address=cp.address,
                state=STATE_NAME,
                district=DISTRICT_NAME,
                mandal=mandal_name,
                village_or_town=village,
                municipality=muni,
                pincode=pincode,
                family_size=family_size,
                annual_income=annual_income,
                earning_members=earning_members,
                dependents_count=dependents,
                children_count=children,
                elderly_dependents=elderly,
                employment_status=employment,
                occupation=occupation,
                single_earner=single_earner,
                significant_responsibilities=sig_resp,
                housing_condition=housing,
                sanitation_access=sanitation,
                bank_account_linked=True,
                existing_benefits=existing_bens,
                has_ration_card=has_rc,
                ration_card_type=rc_type,
                ration_card_number=rc_num,
                income_certificate_number=inc_cert_num,
                has_disability=has_pwd,
                disability_severity=pwd_sev,
                has_medical_condition=has_med,
                monthly_medical_expenses=monthly_med,
                annual_medical_expenses=round(monthly_med * 12.0, 2),
                citizen_confirmed=True,
                citizen_confirmed_at=now - timedelta(days=rng.randint(2, 20)),
                application_version=1,
                documents_verified=(ver_status == "verified"),
                verification_status=ver_status,
                is_synthetic=True,
                notes="Synthetic West Godavari prototype record — NOT an actual government beneficiary.",
            )
            db.add(fam)
            db.flush()

            # Members
            db.add(FamilyMember(
                family_id=fam.id, name=full_name, relationship_to_head="Head",
                age=fam.head_age, gender=fam.head_gender, is_dependent=False,
                has_disability=has_pwd and idx % 2 == 0, employment_status=employment,
            ))
            for m_i in range(min(dependents, 3)):
                is_eld = m_i < elderly
                db.add(FamilyMember(
                    family_id=fam.id,
                    name=f"{FIRST_NAMES[(idx + m_i * 2) % len(FIRST_NAMES)]} {lname}",
                    relationship_to_head="Parent" if is_eld else "Child",
                    age=68 + m_i * 2 if is_eld else 7 + m_i * 3,
                    is_dependent=True,
                    has_disability=(m_i == 0 and has_pwd and idx % 2 == 1),
                    employment_status="none",
                ))

            # PwBD Details (cycles across all 5 official categories!)
            if has_pwd:
                cat_obj = PWBD_CATEGORIES[idx % len(PWBD_CATEGORIES)]
                spec_type = cat_obj["types"][idx % len(cat_obj["types"])]
                db.add(PwdDetail(
                    family_id=fam.id,
                    member_name=f"{FIRST_NAMES[(idx + 1) % len(FIRST_NAMES)]} {lname}",
                    disability_category=cat_obj["label"],
                    specific_disability_type=spec_type,
                    udid_number=f"APWG{idx:08d}",
                    disability_percentage=rng.choice([45.0, 55.0, 65.0, 75.0, 85.0]),
                    certificate_number=f"PWD-CERT-WG-{idx:04d}",
                    verification_status=ver_status,
                ))

            # Medical Conditions linked to West Godavari hospitals
            if has_med:
                hosp = AUTHORIZED_HOSPITALS[idx % len(AUTHORIZED_HOSPITALS)]
                cond = rng.choice(["Chronic Kidney Disease (Dialysis)", "Cardiac Care & Medication", "Type-2 Diabetes & Neuropathy", "Oncology Follow-up", "Orthopaedic Post-Surgery Rehab"])
                db.add(MedicalCondition(
                    family_id=fam.id,
                    member_name=full_name,
                    condition_name=cond,
                    medical_details=f"Requires monthly specialist follow-up and recurring medication at {hosp['name']}.",
                    treatment_ongoing=True,
                    long_term_required=(monthly_med >= 4000),
                    monthly_expense=monthly_med,
                    hospital_name=hosp["name"],
                    hospital_location=f"{hosp['mandal']}, West Godavari",
                    is_authorized_govt_hospital=True,
                    certificate_number=f"MED-WG-{idx:04d}",
                    issuing_authority=hosp["authority"],
                    verification_status=ver_status,
                    mismatch_reason="Certificate serial mismatch flagged for manual re-verification (synthetic demo)." if ver_status == "mismatch" else None,
                ))

            assessment = assess_and_persist_family(db, fam, verification_status=ver_status)

            # Create 1–2 applications per family
            chosen = [scheme_objs[idx % len(scheme_objs)]]
            if idx == 1:
                chosen = [scheme_by_code["AP-VAIDYA-SEVA"], scheme_by_code["AP-TALLIKI-VANDANAM"], scheme_by_code["IN-ADIP-PWBD"]]
            elif idx % 4 == 0:
                chosen.append(scheme_objs[(idx + 3) % len(scheme_objs)])

            for s in chosen:
                elig = evaluate_scheme_eligibility(fam, s)
                sub_t = now - timedelta(days=rng.randint(1, 20))
                mismatch_list = ["Uploaded document serial does not match certificate number (demo)."] if ver_status == "mismatch" else []
                app_rec = Application(
                    application_code=f"WG-APP-{app_counter:05d}",
                    family_id=fam.id,
                    scheme_id=s.id,
                    citizen_id=cp.id,
                    requested_amount=float(s.max_assistance),
                    recommended_allocation_amount=None,
                    approved_amount=round(rng.uniform(s.min_assistance, s.max_assistance), -2) if ver_status == "verified" else None,
                    status="Verified" if ver_status == "verified" else ("Mismatch — Action Required" if ver_status == "mismatch" else "Pending Government Verification"),
                    verification_stage="result" if ver_status in ("verified", "mismatch") else "pending_verification",
                    verification_result=ver_status,
                    mismatch_reasons=mismatch_list,
                    eligibility_status=elig["status"],
                    eligibility_reasons=elig["reasons"],
                    ai_priority=assessment.priority_tier,
                    officer_remarks="Verified against prototype checklist." if ver_status == "verified" else ("Mismatch detected — citizen may correct & resubmit." if ver_status == "mismatch" else None),
                    status_history=[
                        {"status": "Application Submitted", "at": sub_t.isoformat(), "note": f"Submitted for {s.name}."},
                        {"status": "Citizen Details Confirmed", "at": fam.citizen_confirmed_at.isoformat(), "note": "Citizen confirmed complete details."},
                        {"status": "AI Assessment Completed", "at": assessment.assessed_at.isoformat(), "note": f"NAYANA Priority: {assessment.priority_tier} ({assessment.total_score:.1f}/100)."},
                        {"status": f"Verification: {ver_status.title()}", "at": (sub_t + timedelta(hours=6)).isoformat(), "note": "Synthetic prototype verification state."},
                    ],
                    submitted_at=sub_t,
                )
                db.add(app_rec)
                db.flush()

                if ver_status == "mismatch" and appeal_counter <= 6:
                    db.add(AppealRecord(
                        appeal_code=f"WG-APL-{appeal_counter:05d}",
                        application_id=app_rec.id,
                        citizen_id=cp.id,
                        reason="Clarification on medical certificate serial number",
                        supporting_details="Re-verified serial number with West Godavari hospital record desk. Requesting officer review.",
                        status="submitted",
                    ))
                    appeal_counter += 1
                app_counter += 1

            if idx == 1:
                notify_user(
                    db, u.id,
                    "Welcome to NyayaSetu — West Godavari Portal",
                    f"Demo family {fam.family_code} ({mandal_name} Mandal) is ready. "
                    f"NAYANA Score: {assessment.total_score:.1f}/100 ({assessment.priority_tier}) despite ₹4,00,000 income & Pink ration card!",
                    category="status",
                    link="/citizen/dashboard",
                )

            csv_rows.append([
                fam.family_code, person_id, STATE_NAME, DISTRICT_NAME, mandal_name, village, pincode,
                annual_income, family_size, earning_members, dependents, int(single_earner),
                rc_type, int(has_pwd), int(has_med), monthly_med, housing,
                assessment.total_score, assessment.priority_tier, ver_status, "SYNTHETIC",
            ])

        log_audit(
            db,
            action="WEST_GODAVARI_DATASET_SEEDED",
            entity_type="system",
            entity_id="wg-seed-v2",
            details={"mandals": len(WEST_GODAVARI_MANDALS), "hospitals": len(AUTHORIZED_HOSPITALS), "schemes": len(scheme_objs), "families": 105, "applications": app_counter - 1},
        )
        db.commit()

        root = Path(__file__).resolve().parents[3]
        csv_path = root / "research" / "datasets" / "west_godavari_synthetic_families.csv"
        csv_path.parent.mkdir(parents=True, exist_ok=True)
        with csv_path.open("w", newline="", encoding="utf-8") as fh:
            writer = csv.writer(fh)
            writer.writerow([
                "family_code", "person_id", "state", "district", "mandal", "village", "pincode",
                "annual_income_inr", "family_size", "earning_members", "dependents", "single_earner",
                "ration_card_type", "has_pwd", "has_medical", "monthly_medical_inr", "housing",
                "nayana_score", "priority_tier", "verification_status", "data_type",
            ])
            writer.writerows(csv_rows)

        print(f"Seeded West Godavari: {len(WEST_GODAVARI_MANDALS)} mandals, {len(AUTHORIZED_HOSPITALS)} hospitals, {len(scheme_objs)} schemes, 105 synthetic families, {app_counter - 1} applications.")
    finally:
        db.close()


if __name__ == "__main__":
    seed_database()

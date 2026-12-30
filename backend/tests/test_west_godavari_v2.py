"""Functional Test Suite covering ALL 10 Required NyayaSetu West Godavari Test Cases."""
import io
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.database.session import Base, engine, SessionLocal
from app.database.seed import seed_database
from app.models import Family, User, WelfareScheme
from app.services.nayana_service import get_latest_assessment

MINIMAL_PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"


@pytest.fixture(scope="session", autouse=True)
def setup_db():
    Base.metadata.create_all(bind=engine)
    seed_database()


@pytest.fixture
def client():
    return TestClient(app)


def _register_citizen(client: TestClient, email: str):
    r = client.post("/api/auth/citizen/register", json={
        "full_name": "Test WG Citizen",
        "email": email,
        "phone": "+91-9848011111",
        "address": "D.No. 4-12, Gunupudi, Bhimavaram",
        "state": "Andhra Pradesh",
        "district": "West Godavari",
        "mandal": "Bhimavaram",
        "village_or_town": "Gunupudi",
        "pincode": "534201",
        "password": "Password@123",
    })
    assert r.status_code in (201, 409), r.text
    if r.status_code == 409:
        r = client.post("/api/auth/citizen/login", json={"identifier": email, "password": "Password@123"})
    return r.json()["access_token"]


def _login_officer(client: TestClient, emp_id="EMP-WGD-ADM-001", pw="Admin@123"):
    r = client.post("/api/auth/officer/login", json={"employee_id": emp_id, "password": pw})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def test_west_godavari_locations_and_18_schemes(client):
    loc = client.get("/api/locations/west-godavari").json()
    assert loc["district"] == "West Godavari"
    assert loc["total_mandals"] == 20
    assert set(loc["municipalities"]) == {"Bhimavaram", "Tadepalligudem", "Narasapuram", "Palakollu", "Tanuku"}
    assert "Akividu" in loc["nagar_panchayats"]

    hosp = client.get("/api/locations/hospitals").json()
    assert len(hosp["hospitals"]) == 8

    schemes = client.get("/api/schemes").json()
    assert len(schemes) >= 18


def test_case_same_4lakh_income_different_priority():
    db = SessionLocal()
    try:
        f1 = db.query(Family).filter(Family.family_code == "WG-FAM-0001").first()
        f2 = db.query(Family).filter(Family.family_code == "WG-FAM-0002").first()
        a1 = get_latest_assessment(db, f1.id)
        a2 = get_latest_assessment(db, f2.id)
        assert f1.annual_income == f2.annual_income == 400000.0
        assert a1.total_score > a2.total_score + 35.0
        assert a1.priority_tier == "High Priority"
        assert a2.priority_tier == "Low Priority"
    finally:
        db.close()


def test_cases_1_to_10_complete_workflow(client):
    # TC1: White ration card family + upload
    t1 = _register_citizen(client, "tc1.white@nyayasetu.test")
    h1 = {"Authorization": f"Bearer {t1}"}
    f1 = client.post("/api/families", json={
        "head_name": "Ramesh Naidu",
        "mandal": "Tanuku",
        "village_or_town": "Velpuru",
        "pincode": "534211",
        "family_size": 4,
        "annual_income": 120000,
        "earning_members": 1,
        "dependents_count": 3,
        "has_ration_card": True,
        "ration_card_type": "white",
        "ration_card_number": "WAP-TC1-001",
    }, headers=h1)
    assert f1.status_code == 201
    fid1 = f1.json()["id"]

    up1 = client.post(
        "/api/documents/upload",
        data={"family_id": fid1, "doc_type": "ration_card", "doc_number": "WAP-TC1-001"},
        files={"file": ("ration_card.pdf", io.BytesIO(MINIMAL_PDF), "application/pdf")},
        headers=h1,
    )
    assert up1.status_code == 201
    assert up1.json()["verification_status"] == "pending"

    # TC2: No ration card -> income certificate + upload (never auto-rejected)
    t2 = _register_citizen(client, "tc2.nocard@nyayasetu.test")
    h2 = {"Authorization": f"Bearer {t2}"}
    f2 = client.post("/api/families", json={
        "head_name": "Padma Reddy",
        "mandal": "Akividu",
        "family_size": 3,
        "annual_income": 110000,
        "earning_members": 1,
        "dependents_count": 2,
        "has_ration_card": False,
        "ration_card_type": "none",
        "income_certificate_number": "IC-WG-TC2-001",
    }, headers=h2)
    assert f2.status_code == 201
    fid2 = f2.json()["id"]
    up2 = client.post(
        "/api/documents/upload",
        data={"family_id": fid2, "doc_type": "income_certificate", "doc_number": "IC-WG-TC2-001"},
        files={"file": ("income_cert.pdf", io.BytesIO(MINIMAL_PDF), "application/pdf")},
        headers=h2,
    )
    assert up2.status_code == 201

    # TC3 + TC4 + TC5 + TC6: Pink ration card + high medical + PwBD (Cat 3) + UDID + NO confirmation yet
    t3 = _register_citizen(client, "tc3.full@nyayasetu.test")
    h3 = {"Authorization": f"Bearer {t3}"}
    f3 = client.post("/api/families", json={
        "head_name": "Srinivas Sarma",
        "mandal": "Bhimavaram",
        "village_or_town": "Rayalam",
        "pincode": "534201",
        "family_size": 5,
        "annual_income": 400000,
        "earning_members": 1,
        "dependents_count": 4,
        "children_count": 2,
        "elderly_dependents": 1,
        "single_earner": True,
        "significant_responsibilities": True,
        "has_ration_card": True,
        "ration_card_type": "pink",
        "ration_card_number": "WAP-TC3-PINK",
        "has_disability": True,
        "pwd_details": [{
            "member_name": "Kiran Sarma",
            "disability_category": "Category 3: Locomotor Disability",
            "specific_disability_type": "Cerebral Palsy",
            "udid_number": "APWG99990001",
            "disability_percentage": 75,
        }],
        "has_medical_condition": True,
        "monthly_medical_expenses": 7000,
        "medical_conditions": [{
            "member_name": "Lakshmi Sarma",
            "condition_name": "Chronic Kidney Dialysis",
            "treatment_ongoing": True,
            "long_term_required": True,
            "monthly_expense": 7000,
            "hospital_name": "Government Area Hospital, Bhimavaram",
            "hospital_location": "Bhimavaram",
            "certificate_number": "MED-BHV-999",
        }],
    }, headers=h3)
    assert f3.status_code == 201
    fid3 = f3.json()["id"]
    assert f3.json()["citizen_confirmed"] is False
    assert f3.json()["latest_assessment"] is None  # TC6: AI assessment MUST NOT run before confirm!

    # TC6: Application blocked before citizen confirms final review page
    schemes = client.get("/api/schemes").json()
    vaidya_id = next(s["id"] for s in schemes if s["code"] == "AP-VAIDYA-SEVA")
    blocked_app = client.post("/api/applications", json={"family_id": fid3, "scheme_id": vaidya_id}, headers=h3)
    assert blocked_app.status_code == 400

    # Upload medical cert (check hospital directory hint, still pending!)
    up_med = client.post(
        "/api/documents/upload",
        data={"family_id": fid3, "doc_type": "medical_certificate", "doc_number": "MED-BHV-999", "hospital_name": "Government Area Hospital, Bhimavaram"},
        files={"file": ("medical.pdf", io.BytesIO(MINIMAL_PDF), "application/pdf")},
        headers=h3,
    )
    assert up_med.status_code == 201
    assert up_med.json()["hospital_directory_check"]["in_directory"] is True
    assert up_med.json()["verification_status"] == "pending"  # Never auto-verified!

    # TC7: Citizen confirms -> AI generates multidimensional score & priority
    conf = client.post(f"/api/families/{fid3}/confirm", headers=h3)
    assert conf.status_code == 200
    assert conf.json()["citizen_confirmed"] is True
    assert conf.json()["latest_assessment"]["priority_tier"] == "High Priority"
    assert conf.json()["verification_status"] == "pending"  # AI NEVER sets Verified!
    assert len(conf.json()["latest_assessment"]["recommended_schemes"]) > 0

    # Submit application (NO citizen subsidy amount field)
    app_res = client.post("/api/applications", json={"family_id": fid3, "scheme_id": vaidya_id}, headers=h3)
    assert app_res.status_code == 201
    app_id = app_res.json()["id"]
    assert app_res.json()["verification_result"] == "pending"

    # TC8: Officer logs in and sees application, docs, AI score & priority list
    off_tok = _login_officer(client)
    oh = {"Authorization": f"Bearer {off_tok}"}
    assert client.get("/api/officer/dashboard", headers=oh).status_code == 200
    q_list = client.get("/api/applicants?mandal=Bhimavaram&priority=High%20Priority", headers=oh).json()
    assert any(r["application_id"] == app_id for r in q_list)

    # TC9: Only officer changes verification status to Verified
    ver = client.put(f"/api/applications/{app_id}/verify", json={
        "verification_result": "verified",
        "officer_remarks": "Verified medical cert & Pink card.",
        "approved_amount": 30000,
    }, headers=oh)
    assert ver.status_code == 200
    assert ver.json()["verification_result"] == "verified"

    # TC10: Citizen opens tracker and sees updated Verified status & history
    my_apps = client.get("/api/applications/me", headers=h3).json()
    target = next(a for a in my_apps if a["id"] == app_id)
    assert target["verification_result"] == "verified"
    assert target["approved_amount"] == 30000.0
    assert len(target["status_history"]) >= 5


def test_chatbot_guardrails_and_guidance(client):
    # Never asks for/accepts subsidy amount demand
    r1 = client.post("/api/assistant/chat", json={"message": "How much money can I demand? Give me 50000"})
    assert r1.status_code == 200
    assert "does not ask citizens to request or choose" in r1.json()["reply"].lower()

    # Explains all 5 PwBD categories
    r2 = client.post("/api/assistant/chat", json={"message": "Explain PwBD categories and UDID"})
    assert r2.status_code == 200
    assert "Category 5" in r2.json()["reply"]
    assert "UDID" in r2.json()["reply"]

    # Explains medical certificate verification honestly
    r3 = client.post("/api/assistant/chat", json={"message": "How are medical certificates verified?"})
    assert r3.status_code == 200
    assert "never marks a medical certificate as verified automatically" in r3.json()["reply"].lower()

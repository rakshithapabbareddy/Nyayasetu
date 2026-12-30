"""Comprehensive Automated Test Suite for NYAYASETU.

Covers:
1. Authentication & Role-Based Access Control (RBAC)
2. NAYANA AI Vulnerability Scoring, Missing Data & Explainability
3. Separate Scheme-Specific Eligibility Rules
4. Google OR-Tools Classical Optimization & Baseline Constraints
5. IBM Qiskit QUBO/Ising & QAOA Simulator + Independent Validation & Repair
6. End-to-End Integration (Register -> Family -> Apply -> Verify -> Optimize -> Review -> Appeal -> Reports)
"""
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.database.session import Base, engine
from app.database.seed import seed_database
from app.ai.nayana.vulnerability_scoring import calculate_vulnerability_score
from app.ai.nayana.explainability import build_explanation
from app.optimization.classical.ortools_allocator import (
    run_baseline_allocation,
    run_ortools_optimization,
)
from app.optimization.quantum.qaoa_optimizer import run_qaoa_optimization
from app.optimization.quantum.validation import (
    validate_quantum_solution,
    repair_quantum_allocations,
)


@pytest.fixture(scope="session", autouse=True)
def setup_test_db():
    Base.metadata.create_all(bind=engine)
    seed_database()


@pytest.fixture
def client():
    return TestClient(app)


def _login_citizen(client: TestClient, email: str = "citizen.demo@nyayasetu.in", pw: str = "Citizen@123") -> dict:
    r = client.post("/api/auth/citizen/login", json={"identifier": email, "password": pw})
    assert r.status_code == 200, r.text
    return r.json()


def _login_officer(client: TestClient, emp_id: str = "EMP-ADM-001", pw: str = "Admin@123") -> dict:
    r = client.post("/api/auth/officer/login", json={"employee_id": emp_id, "password": pw})
    assert r.status_code == 200, r.text
    return r.json()


# --- 1. NAYANA AI Unit Tests ---
def test_nayana_score_normalization_and_exact_sum():
    data = {
        "annual_income": 75000,
        "family_size": 6,
        "dependents_count": 4,
        "elderly_dependents": 1,
        "annual_medical_expenses": 35000,
        "has_disability": True,
        "disability_severity": "severe",
        "employment_status": "daily_wage",
        "housing_condition": "kutcha",
        "sanitation_access": False,
    }
    res = calculate_vulnerability_score(data)
    assert 0.0 <= res.total_score <= 100.0
    assert res.category in ("Very High Vulnerability", "High Vulnerability")
    factor_sum = round(sum(f.weighted_contribution for f in res.factors), 2)
    assert abs(factor_sum - res.total_score) <= 0.15
    assert res.data_completeness_pct == 100.0

    exp = build_explanation("FAM-TEST", res)
    assert "FAM-TEST" in exp["summary"]
    assert f"{res.total_score:.1f}" in exp["summary"]
    assert len(exp["bullets"]) == 7


def test_nayana_missing_fields_handling():
    data = {
        "annual_income": None,
        "family_size": 4,
        "dependents_count": 2,
        "elderly_dependents": 0,
        "annual_medical_expenses": None,
        "has_disability": False,
        "employment_status": None,
        "housing_condition": "semi_pucca",
        "sanitation_access": True,
    }
    res = calculate_vulnerability_score(data)
    assert len(res.missing_fields) == 3
    assert res.data_completeness_pct < 100.0
    assert 0.0 <= res.total_score <= 100.0


# --- 2. Classical Optimization Tests ---
def test_ortools_and_baseline_respect_hard_constraints():
    candidates = [
        {"application_id": 1, "vulnerability_score": 92, "requested_amount": 30000, "is_eligible": True},
        {"application_id": 2, "vulnerability_score": 85, "requested_amount": 25000, "is_eligible": True},
        {"application_id": 3, "vulnerability_score": 30, "requested_amount": 25000, "is_eligible": True},
        {"application_id": 4, "vulnerability_score": 95, "requested_amount": 40000, "is_eligible": False},
    ]
    budget = 50000.0
    res_cls = run_ortools_optimization(candidates, budget, min_assistance=5000, max_assistance=30000)
    assert res_cls["validation"]["valid"] is True
    assert res_cls["total_allocated"] <= budget + 0.01
    assert res_cls["allocations"][4] == 0.0  # Ineligible gets zero

    res_base = run_baseline_allocation(candidates, budget, min_assistance=5000, max_assistance=30000)
    assert res_base["validation"]["valid"] is True
    assert res_base["total_allocated"] <= budget + 0.01
    assert res_base["allocations"][4] == 0.0
    # Equity-weighted objective of OR-Tools should meet or beat FIFO baseline
    assert res_cls["objective_value"] >= res_base["objective_value"]


# --- 3. Quantum QAOA & Independent Validator Tests ---
def test_qaoa_simulator_and_validation():
    candidates = [
        {"application_id": 1, "family_code": "FAM-1", "vulnerability_score": 91, "requested_amount": 20000, "is_eligible": True},
        {"application_id": 2, "family_code": "FAM-2", "vulnerability_score": 78, "requested_amount": 20000, "is_eligible": True},
        {"application_id": 3, "family_code": "FAM-3", "vulnerability_score": 65, "requested_amount": 20000, "is_eligible": True},
        {"application_id": 4, "family_code": "FAM-4", "vulnerability_score": 88, "requested_amount": 25000, "is_eligible": False},
    ]
    budget = 40000.0
    res = run_qaoa_optimization(
        candidates, budget_limit=budget, min_assistance=5000, max_assistance=25000,
        max_applicants=3, reps=1, maxiter=25, seed=42,
    )
    assert res["is_simulator"] is True
    assert res["validation"]["valid"] is True
    assert res["total_allocated"] <= budget + 0.01
    assert res["allocations"][4] == 0.0
    assert res["quantum_metadata"]["n_qubits"] >= 3
    assert res["quantum_metadata"]["quantum_advantage_claimed"] is False


def test_quantum_invalid_solution_rejected_and_repaired():
    candidates = [
        {"application_id": 1, "vulnerability_score": 90, "requested_amount": 30000, "is_eligible": True},
        {"application_id": 2, "vulnerability_score": 50, "requested_amount": 30000, "is_eligible": True},
        {"application_id": 3, "vulnerability_score": 80, "requested_amount": 20000, "is_eligible": False},
    ]
    bad_alloc = {1: 30000.0, 2: 30000.0, 3: 15000.0}
    raw_val = validate_quantum_solution(candidates, bad_alloc, budget_limit=40000, min_assistance=5000, max_assistance=30000)
    assert raw_val["valid"] is False
    assert len(raw_val["violations"]) >= 2

    repaired, actions = repair_quantum_allocations(candidates, bad_alloc, budget_limit=40000, min_assistance=5000, max_assistance=30000)
    assert len(actions) > 0
    post_val = validate_quantum_solution(candidates, repaired, budget_limit=40000, min_assistance=5000, max_assistance=30000)
    assert post_val["valid"] is True
    assert repaired[3] == 0.0
    assert repaired[1] == 30000.0  # Higher vulnerability kept over lower


# --- 4. Authentication & RBAC API Tests ---
def test_auth_and_rbac(client):
    # Invalid logins
    assert client.post("/api/auth/citizen/login", json={"identifier": "citizen.demo@nyayasetu.in", "password": "wrong"}).status_code == 401
    assert client.post("/api/auth/officer/login", json={"employee_id": "EMP-DEL-001", "password": "wrong"}).status_code == 401
    assert client.get("/api/officer/dashboard").status_code == 401

    # Citizen cannot access officer routes
    cit = _login_citizen(client)
    cit_headers = {"Authorization": f"Bearer {cit['access_token']}"}
    assert client.get("/api/officer/dashboard", headers=cit_headers).status_code == 403
    assert client.post("/api/optimization/classical", json={"district": "Central Delhi"}, headers=cit_headers).status_code == 403

    # District officer restricted to assigned district
    del_off = _login_officer(client, "EMP-DEL-001", "Officer@123")
    del_headers = {"Authorization": f"Bearer {del_off['access_token']}"}
    assert client.get("/api/officer/dashboard", headers=del_headers).status_code == 200
    assert client.post("/api/optimization/classical", json={"district": "Pune", "budget_limit": 100000}, headers=del_headers).status_code == 403
    # District officer cannot edit global NAYANA weights
    assert client.put("/api/nayana/config", json={"weights": {"household_income": 1.0}, "thresholds": {"very_high": 80, "high": 60, "moderate": 40}}, headers=del_headers).status_code == 403


# --- 5. Full End-to-End API Integration Flow ---
def test_end_to_end_welfare_workflow(client):
    # Register fresh citizen
    reg = client.post("/api/auth/citizen/register", json={
        "full_name": "Test Integration Citizen",
        "email": "e2e.citizen@nyayasetu.test",
        "phone": "+91-9999988888",
        "address": "12 Civic Lane, Central Delhi",
        "district": "Central Delhi",
        "state": "Delhi",
        "password": "StrongPassword@1",
    })
    assert reg.status_code == 201, reg.text
    token = reg.json()["access_token"]
    assert reg.json()["user"]["person_id"].startswith("PER-")
    cit_h = {"Authorization": f"Bearer {token}"}

    # Register family
    fam = client.post("/api/families", json={
        "annual_income": 95000,
        "family_size": 5,
        "dependents_count": 3,
        "elderly_dependents": 1,
        "annual_medical_expenses": 28000,
        "has_disability": False,
        "employment_status": "daily_wage",
        "housing_condition": "kutcha",
        "sanitation_access": False,
    }, headers=cit_h)
    assert fam.status_code == 201, fam.text
    fam_id = fam.json()["id"]
    assert fam.json()["latest_assessment"]["total_score"] >= 60

    # Apply for health scheme
    schemes = client.get("/api/schemes").json()
    health_id = next(s["id"] for s in schemes if s["code"] == "SCH-HEALTH")
    app_res = client.post("/api/applications", json={
        "family_id": fam_id,
        "scheme_id": health_id,
        "requested_amount": 25000,
    }, headers=cit_h)
    assert app_res.status_code == 201, app_res.text
    app_id = app_res.json()["id"]
    assert app_res.json()["eligibility_status"] == "pending_verification"

    # Officer verifies documents -> becomes eligible
    admin = _login_officer(client, "EMP-ADM-001", "Admin@123")
    adm_h = {"Authorization": f"Bearer {admin['access_token']}"}
    ver = client.put(f"/api/applications/{app_id}/verify", json={
        "documents_verified": True,
        "verification_status": "verified",
        "decision_reason": "Documents checked and verified.",
    }, headers=adm_h)
    assert ver.status_code == 200
    assert ver.json()["eligibility_status"] == "eligible"

    # Run OR-Tools + QAOA + Compare
    cls_run = client.post("/api/optimization/classical", json={
        "district": "Central Delhi", "scheme_id": health_id, "budget_limit": 120000
    }, headers=adm_h)
    assert cls_run.status_code == 200
    assert cls_run.json()["constraints_valid"] is True

    qaoa_run = client.post("/api/optimization/quantum", json={
        "district": "Central Delhi", "scheme_id": health_id, "budget_limit": 80000, "max_applicants": 3, "maxiter": 20
    }, headers=adm_h)
    assert qaoa_run.status_code == 200
    assert qaoa_run.json()["constraints_valid"] is True
    assert qaoa_run.json()["is_simulator"] is True

    cmp_res = client.get("/api/optimization/compare?district=Central%20Delhi", headers=adm_h)
    assert cmp_res.status_code == 200
    assert "ortools" in cmp_res.json()["methods_available"]
    assert "qaoa" in cmp_res.json()["methods_available"]

    # Human review on first allocation
    first_alloc = cls_run.json()["allocations"][0]
    rev = client.post(f"/api/optimization/allocations/{first_alloc['id']}/review", json={
        "action": "approved",
        "override_reason": "Verified high need and valid scheme eligibility.",
    }, headers=adm_h)
    assert rev.status_code == 200

    # Citizen files appeal & officer resolves
    apl = client.post("/api/appeals", json={
        "application_id": app_id,
        "reason": "Additional hospital bill incurred",
        "supporting_details": "Submitting follow-up request for officer reassessment review.",
    }, headers=cit_h)
    assert apl.status_code == 201
    apl_id = apl.json()["id"]
    res_apl = client.put(f"/api/appeals/{apl_id}/resolve", json={
        "status": "reassessment_requested",
        "officer_notes": "Reassessment completed and queued for next cycle.",
    }, headers=adm_h)
    assert res_apl.status_code == 200

    # Export CSV and PDF report
    csv_r = client.get("/api/reports/comparison?format=csv", headers=adm_h)
    pdf_r = client.get("/api/reports/comparison?format=pdf", headers=adm_h)
    assert csv_r.status_code == 200 and b"Run Code" in csv_r.content
    assert pdf_r.status_code == 200 and pdf_r.content.startswith(b"%PDF")

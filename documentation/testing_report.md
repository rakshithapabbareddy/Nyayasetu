# NYAYASETU — Automated Testing & Verification Report

**Date:** December 30, 2026  
**Environment:** Windows PowerShell 5.1 • Python 3.15.0 (`backend/.venv`) • Node v20.18.0  
**Packages Verified:** FastAPI 0.170.4 • SQLAlchemy 2.1.10 • Pydantic 2.14.4 • OR-Tools 10.0.0rc1 (`cp_model` CP-SAT) • Qiskit 2.6.3 • Qiskit Optimization 0.7.0 • Qiskit Algorithms 0.4.0 • Scikit-learn 1.10.0 • Pandas 3.1.2 • ReportLab 5.2.0 • React 18.3 • Vite 6.4.6

---

## 1. Automated Backend & Integration Test Results (`pytest -v`)

**Command:** `.\.venv\Scripts\python.exe -m pytest -v`  
**Result:** **7 / 7 PASSED (100%)** in **29.74 seconds**

| Test Case | Module Covered | Result | Key Assertions Verified |
|---|---|---|---|
| `test_nayana_score_normalization_and_exact_sum` | NAYANA AI | **PASSED** | Score strictly in `[0, 100]`, exact factor contribution sum matches composite score, 7 explanation bullets derived from live math. |
| `test_nayana_missing_fields_handling` | NAYANA AI | **PASSED** | Missing `income`, `medical`, and `employment` flagged cleanly; `data_completeness_pct < 100%`; safe neutral placeholders applied. |
| `test_ortools_and_baseline_respect_hard_constraints` | Classical Optimization | **PASSED** | Google OR-Tools CP-SAT & FIFO Baseline respect hard budget cap, ineligible applicants receive `0`, OR-Tools meets/exceeds baseline equity objective. |
| `test_qaoa_simulator_and_validation` | Quantum Optimization | **PASSED** | QUBO → Ising → QAOA executes on `StatevectorSampler` simulator; `is_simulator=True`, `quantum_advantage_claimed=False`, independent validator passes, ineligible receives `0`. |
| `test_quantum_invalid_solution_rejected_and_repaired` | Quantum Validator | **PASSED** | Synthetic invalid quantum sample (budget overrun + ineligible grant) rejected by validator and deterministically repaired prioritizing higher vulnerability. |
| `test_auth_and_rbac` | Auth & Security | **PASSED** | Invalid credentials return `401`; unauthenticated requests return `401`; citizen blocked from officer/optimization routes (`403`); district officer blocked from unassigned district & admin config (`403`). |
| `test_end_to_end_welfare_workflow` | Full Integration | **PASSED** | Citizen registration (`PER-...`) → Family profile → Application (`pending_verification`) → Officer verification (`eligible`) → OR-Tools run → QAOA run → Comparison endpoint → Human review decision → Appeal submission & resolution → CSV & PDF report export (`%PDF`). |

---

## 2. Frontend Production Build Verification

**Command:** `npm run build` inside `frontend/`  
**Result:** **PASSED** (`exit code 0`, **2,080 modules transformed** in 33.72s)
- Output: `dist/index.html` (0.76 kB), `dist/assets/index-BmoSPuJP.css` (31.63 kB), `dist/assets/index-DT-PXsTl.js` (806.32 kB).

---

## 3. Research & Documentation PDF Verification

**Command:** `.\.venv\Scripts\python.exe scripts\generate_docs_pdf.py`  
**Outputs Generated:**
- `research/research_analyst_report.pdf`
- `documentation/PRD.pdf`
- `documentation/SRS.pdf`

---

## 4. Synthetic Dataset Seeding Verification

**Command:** `.\.venv\Scripts\python.exe -m app.database.seed`  
**Result:** Seeded **120 synthetic families**, **161 welfare applications**, **4 government employee accounts**, **4 welfare schemes**, and **3 district budgets + 12 scheme budgets**.  
**CSV Export:** `research/datasets/synthetic_families.csv`.

---

## 5. Issues Discovered & Resolved During Testing

1. **OR-Tools 10 API Change:** `ortools.linear_solver.pywraplp` was removed in `ortools==10.0.0rc1`. Upgraded `ortools_allocator.py` to use Google OR-Tools' flagship `ortools.sat.python.cp_model` (CP-SAT) exact integer solver with snake_case v10 methods (`new_bool_var`, `new_int_var`, `add`, `maximize`, `solve`, `value`), eliminating floating-point budget overshoot and deprecation warnings.
2. **PDF Script Relative Path:** Fixed `Path(__file__).resolve().parents[1]` → `parents[2]` in `backend/scripts/generate_docs_pdf.py` so PDFs output to root `research/` and `documentation/` directories.
3. **Node Engine Version Note:** `modern-web-guidance` CLI requires Node >= 22 (environment has Node v20.18.0); applied accessible modern HTML/CSS standards directly.

---

## 6. Known Scope Notes & Alternatives

- **Database Mode:** PostgreSQL 18 is installed locally (`C:\Program Files\PostgreSQL\18`) and fully supported via `DATABASE_URL=postgresql+psycopg2://...` plus `docker-compose.yml`. Local verification used SQLite (`backend/nyayasetu.db`) for zero-setup portability without requiring elevated service credentials.
- **Quantum Hardware:** QAOA runs on IBM Qiskit's local `StatevectorSampler` simulator (`QUANTUM_BACKEND_MODE=simulator`). Connecting real IBM Quantum hardware is an optional future extension requiring an API token and Runtime backend.

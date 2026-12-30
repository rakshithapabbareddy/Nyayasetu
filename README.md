# NYAYASETU — Equity-First Welfare Subsidy Allocator

> *"Bridging the gap between welfare needs and fair distribution."*

**AI Assessment Module:** NAYANA (Explainable Multidimensional Vulnerability Assessment)  
**Classical Optimization:** Google OR-Tools (CBC MILP) + FIFO Baseline  
**Quantum-Assisted Optimization:** IBM Qiskit + Qiskit Optimization + QAOA (`StatevectorSampler` local simulator)  
**Domain:** Quantum AI in Governance  

---

## Key Architectural Principles

1. **Strict Module Separation:** `NAYANA` (`backend/app/ai/nayana/`), `Eligibility` (`backend/app/services/eligibility.py`), `Classical OR-Tools` (`backend/app/optimization/classical/`), and `Quantum QAOA` (`backend/app/optimization/quantum/`) are completely decoupled packages.
2. **Vulnerability Score ≠ Eligibility:** A low NAYANA vulnerability score never automatically rejects an applicant; statutory scheme rules are evaluated independently.
3. **Human Final Authority:** Optimization engines recommend allocations only. Authorized government welfare officers approve, modify, or reject grants with mandatory recorded reasons.
4. **Honest Quantum Benchmarking:** QAOA executes on a local **Qiskit `StatevectorSampler` simulator** over a compact QUBO sub-problem. Every raw quantum sample is independently validated (and deterministically repaired if needed). No quantum advantage is claimed.
5. **Privacy & Synthetic Data:** Only deterministically generated synthetic households (120 families across 3 districts) are used. Zero real citizen PII exists anywhere in this repo.

---

## Demo Credentials (Synthetic Dataset)

| Portal | Role / Scope | Identifier | Password |
|---|---|---|---|
| **Citizen Portal** | Citizen Demo (`FAM-0001`) | `citizen.demo@nyayasetu.in` *(or `PER-2026-00001`)* | `Citizen@123` |
| **Officer Portal** | State Admin (All Districts) | `EMP-ADM-001` | `Admin@123` |
| **Officer Portal** | District Officer — Central Delhi | `EMP-DEL-001` | `Officer@123` |
| **Officer Portal** | District Officer — Pune | `EMP-PUN-001` | `Officer@123` |
| **Officer Portal** | District Officer — Varanasi | `EMP-VAR-001` | `Officer@123` |

> Government officer accounts **cannot** be self-registered; they are provisioned exclusively by administrators (`POST /api/auth/officers`).

---

## Prerequisites

- **Python** 3.11+ (tested on Python 3.15 in this workspace)
- **Node.js** 18+ & **npm** 9+ (tested on Node v20.18.0)
- **PostgreSQL** 16/18 (recommended for production/local server) — or SQLite (`sqlite:///./nyayasetu.db`) for zero-setup development/testing

---

## Quick Start (Local Development)

### 1. Environment Variables
Copy `.env.example` to `backend/.env` and configure `DATABASE_URL` and `JWT_SECRET_KEY`:
- **PostgreSQL:** `DATABASE_URL=postgresql+psycopg2://postgres:YOUR_PASSWORD@localhost:5432/nyayasetu`
- **SQLite (zero-setup default):** `DATABASE_URL=sqlite:///./nyayasetu.db`

### 2. Backend Setup, Seed & Run
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Generate PDF research & architecture documents (optional, already generated)
python scripts\generate_docs_pdf.py

# Seed 120 synthetic families, 4 schemes, 3 district budgets & 4 officer accounts
python -m app.database.seed

# Start FastAPI server (Swagger UI at http://localhost:8000/docs)
uvicorn app.main:app --reload --port 8000
```

### 3. Frontend Setup & Run
```powershell
cd frontend
npm install
npm run dev
```
Open **http://localhost:5173** in your browser. Vite proxies `/api/*` requests directly to `http://127.0.0.1:8000`.

### 4. Docker Compose (Optional)
```bash
docker compose up --build
```
Starts PostgreSQL 16, FastAPI backend (`:8000`), and React frontend (`:5173`).

---

## Running Automated Tests
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```
Tests cover:
- Auth, password hashing, Person ID generation, invalid logins, and district-scoped RBAC
- NAYANA scoring normalization, exact factor contribution sums, missing-field handling, and explainability text
- Separate scheme eligibility rules
- Google OR-Tools MILP & Baseline constraint enforcement
- IBM Qiskit QUBO/Ising construction, QAOA simulator execution, invalid solution rejection, and repair protocol
- End-to-end integration from registration → family → application → officer verification → optimization → human review → appeal → CSV/PDF report export

---

## Repository Structure

```
NYAYASETU/
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── core/               # config, bcrypt + JWT security
│   │   ├── auth/               # RBAC dependencies & district guards
│   │   ├── database/           # SQLAlchemy session & synthetic seed script
│   │   ├── models/             # 17 relational ORM tables
│   │   ├── schemas/            # Pydantic validation schemas
│   │   ├── routes/             # auth, citizen, officer, optimization, common
│   │   ├── services/           # eligibility, nayana_service, audit, PDF/CSV reports
│   │   ├── ai/nayana/          # vulnerability_scoring, explainability, factor_analysis
│   │   └── optimization/
│   │       ├── classical/      # ortools_allocator.py (CBC MILP + baseline)
│   │       ├── quantum/        # qubo_model.py, qaoa_optimizer.py, validation.py
│   │       └── comparison/     # metrics.py, comparison_service.py
│   ├── scripts/generate_docs_pdf.py
│   ├── tests/test_nyayasetu.py
│   └── requirements.txt
├── frontend/
│   └── src/
│       ├── components/         # UI system, ProtectedRoute
│       ├── context/            # AuthContext
│       ├── layouts/            # PortalLayout (Citizen & Officer)
│       ├── pages/              # Landing, Dual Logins, Citizen (5), Officer (11)
│       └── services/           # Axios API client & report downloader
├── research/
│   ├── research_analyst_report.pdf
│   ├── research_analyst_report.md
│   ├── research_references.md
│   ├── research_papers/
│   └── datasets/synthetic_families.csv
├── documentation/
│   ├── PRD.pdf / PRD.md
│   ├── SRS.pdf / SRS.md
│   ├── architecture.md
│   ├── database_schema.md
│   ├── API_documentation.md
│   └── testing_report.md
├── .env.example
└── docker-compose.yml
```

---

## Troubleshooting

- **PostgreSQL connection refused:** Ensure PostgreSQL 18 service is running and database `nyayasetu` exists, or use `DATABASE_URL=sqlite:///./nyayasetu.db` for local testing.
- **QAOA slow on large inputs:** Simulator qubits scale exponentially; the UI intentionally caps QAOA sub-problems at 2–6 prioritized applicants (`p=1` or `2`). Classical OR-Tools handles the full eligible district pool in milliseconds.
- **401 Unauthorized after restart:** Clear browser `localStorage` or sign in again if `JWT_SECRET_KEY` changed.

# NYAYASETU — System Architecture Document

## 1. High-Level Layered Architecture

```mermaid
flowchart TB
    subgraph Client["Frontend (React + Vite + Tailwind CSS + Recharts)"]
        LP["Landing Page (Dual Portal Entry)"]
        CP["Citizen Portal (Person ID)"]
        OP["Government Officer Portal (Employee ID)"]
    end

    subgraph API["Backend (FastAPI + Pydantic + JWT RBAC)"]
        AUTH["Auth & RBAC Middleware"]
        ROUTES["REST API Routes (/api/*)"]
        SVC["Domain Services (Eligibility, Budgets, Appeals, Notifications, Reports)"]
    end

    subgraph Modules["Decoupled Analytical & Optimization Engines"]
        NAYANA["NAYANA AI Module\n(vulnerability_scoring.py\nfactor_analysis.py\nexplainability.py)"]
        CLS["Classical Optimizer\n(Google OR-Tools MILP\n+ Baseline Allocator)"]
        QTM["Quantum Optimizer\n(QUBO → Ising → QAOA\n+ Independent Validator)"]
        CMP["Comparison & Fairness\n(Equity Metrics & Diff Engine)"]
    end

    subgraph Data["Persistence Layer"]
        DB[("PostgreSQL 18\n(SQLAlchemy ORM)")]
        AUDIT["Immutable Audit Logs"]
    end

    Client -->|"HTTPS / JSON + Bearer JWT"| API
    API --> SVC
    SVC --> NAYANA
    SVC --> CLS
    SVC --> QTM
    CLS --> CMP
    QTM --> CMP
    SVC --> DB
    API --> AUDIT
```

## 2. Strict Module Independence

1. **`backend/app/ai/nayana/`** — Pure Python + NumPy + Pandas + Scikit-learn. Zero imports from `qiskit` or `ortools`. Evaluates family vulnerability independently of scheme rules and budgets.
2. **`backend/app/services/eligibility.py`** — Pure statutory rule evaluator. Never rejects an applicant based solely on NAYANA score.
3. **`backend/app/optimization/classical/`** — Google OR-Tools CBC MILP solver + Baseline allocator. Consumes eligible applicant IDs, NAYANA vulnerability scores, requested grants, min/max caps, and district/scheme budget.
4. **`backend/app/optimization/quantum/`** — Qiskit / Qiskit Optimization QUBO → Ising → QAOA simulator module. Includes independent `validation.py` that audits every returned bitstring and executes deterministic repair only when explicitly logged.
5. **`backend/app/optimization/comparison/`** — Evaluates both engines using identical fairness definitions (high-vulnerability share, vulnerability-weighted assistance, Gini disparity, coverage, unmet demand, utilization %, runtime, pass/fail validation).

## 3. Security & Authorization Boundaries

- **JWT Claims:** `{ sub: user_id, role: "citizen"|"officer"|"admin", identifier: person_id|employee_id, district: str|null, exp: timestamp }`
- **Citizen Guard (`require_citizen`):** Queries automatically scoped to `user_id` / owned `family_id`. Zero access to `/api/admin/*`, `/api/budgets/*` writes, or `/api/optimization/*`.
- **Officer Guard (`require_officer`):** Queries automatically scoped to officer's assigned `district` (unless `role == "admin"`).
- **Password Security:** `bcrypt` salted hashing; password recovery uses single-use time-limited reset token (returned in dev sandbox response or logged for local demo testing, never exposing password hashes).

## 4. Database Portability
Configured via `DATABASE_URL` environment variable:
- **Production / Local Standard:** PostgreSQL (`postgresql+psycopg2://...`) — compatible with the installed PostgreSQL 18 server and `docker-compose.yml`.
- **Automated Test / Zero-Setup Fallback:** SQLite (`sqlite:///./nyayasetu_dev.db`) when explicitly configured via env var, ensuring tests and fresh checkouts remain runnable if Postgres credentials aren't started yet.

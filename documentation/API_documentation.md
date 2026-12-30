# NYAYASETU — REST API Documentation

Interactive OpenAPI / Swagger UI is automatically served at `http://localhost:8000/docs` when the backend runs.

## Authentication (`/api/auth`)
- `POST /api/auth/citizen/register` — Register new citizen account & generate unique `Person ID`.
- `POST /api/auth/citizen/login` — Authenticate citizen and return JWT.
- `POST /api/auth/officer/login` — Authenticate government welfare officer using `Employee ID` and password.
- `POST /api/auth/forgot-password` — Request time-limited password recovery token (citizen).
- `POST /api/auth/reset-password` — Reset password using recovery token.
- `GET /api/auth/me` — Fetch authenticated user profile.
- `PUT /api/auth/profile` — Update citizen profile.
- `POST /api/auth/officers` *(Admin only)* — Provision a new government employee account.

## Citizen Family & Applications (`/api/citizen`, `/api/families`, `/api/applications`)
- `GET /api/families/me` — Get citizen's family profile(s) & members.
- `POST /api/families` — Register household socioeconomic profile (auto-runs NAYANA assessment).
- `PUT /api/families/{family_id}` — Update household profile (flags re-verification & recalculates NAYANA).
- `GET /api/schemes` — List active welfare schemes and eligibility rules.
- `POST /api/applications` — Submit welfare scheme application (evaluates eligibility separately).
- `GET /api/applications/me` — List citizen's applications with tracking timeline.
- `GET /api/applications/{app_id}` — View application detail (owner or authorized district officer).
- `POST /api/appeals` — Submit appeal for an application.
- `GET /api/appeals/me` — Track citizen's appeals.

## Officer Administration (`/api/officer`, `/api/applicants`, `/api/nayana`, `/api/budgets`)
- `GET /api/officer/dashboard` — District summary KPIs, vulnerability distribution, budget usage, appeals.
- `GET /api/applicants` — Search/filter applicants within officer's district scope.
- `PUT /api/applications/{app_id}/verify` — Verify documents & update eligibility/application status.
- `GET /api/nayana/assessments` — List family vulnerability assessments.
- `GET /api/nayana/assessments/{family_id}` — Detailed factor contributions, explanation, missing fields, limitations.
- `POST /api/nayana/reassess/{family_id}` — Trigger NAYANA reassessment for a family.
- `GET /api/nayana/config` / `PUT /api/nayana/config` *(Admin)* — Read/update demonstration weights & thresholds.
- `GET /api/nayana/cluster-analysis` — Exploratory scikit-learn peer-group profiling on cohort.
- `GET /api/eligibility/evaluate/{app_id}` — Re-run scheme eligibility check with detailed rule breakdown.
- `GET /api/budgets/districts` / `PUT /api/budgets/districts/{id}` — Manage district budgets.
- `GET /api/budgets/schemes` / `PUT /api/budgets/schemes/{id}` — Manage scheme budgets & caps.

## Optimization, Comparison & Fairness (`/api/optimization`)
- `POST /api/optimization/baseline` — Execute Baseline proportional/equal-share allocator.
- `POST /api/optimization/classical` — Execute Google OR-Tools MILP optimizer.
- `POST /api/optimization/quantum` — Execute IBM Qiskit QAOA simulator optimizer + independent validator.
- `GET /api/optimization/runs` — List persisted optimization runs.
- `GET /api/optimization/runs/{run_id}` — Inspect run results, family-wise allocations, validation & quantum metadata.
- `GET /api/optimization/compare` — Side-by-side comparison of Baseline, OR-Tools, and QAOA runs (actual measured results).
- `POST /api/optimization/allocations/{allocation_id}/review` — Officer approve/modify/reject allocation with mandatory reason.

## Appeals, Notifications, Reports & Audit Logs
- `GET /api/appeals` *(Officer)* — List district appeals.
- `PUT /api/appeals/{appeal_id}/resolve` *(Officer)* — Adjudicate appeal (uphold/dismiss/request reassessment).
- `GET /api/notifications` / `PUT /api/notifications/{id}/read` / `PUT /api/notifications/read-all`
- `GET /api/reports/{report_type}?format=csv|pdf` — Export reports (`applicants`, `vulnerability`, `eligibility`, `budgets`, `allocations`, `comparison`, `fairness`, `appeals`).
- `GET /api/audit-logs` *(Officer/Admin)* — Inspect governance audit trail.

# NYAYASETU — Software Requirements Specification (SRS)

**System:** NYAYASETU (Equity-First Welfare Subsidy Allocator)  
**Version:** 1.0  
**Standard Alignment:** IEEE 830 / ISO 29148 (adapted)  

---

## 1. System Overview
NYAYASETU is a full-stack web platform comprising a **React + Tailwind CSS** SPA frontend, a **FastAPI + SQLAlchemy** Python backend, a **PostgreSQL** relational database (with optional local SQLite test profile for isolated CI), a standalone **NAYANA AI** assessment package, a standalone **OR-Tools** classical optimizer, and a standalone **Qiskit QAOA** quantum optimizer.

## 2. Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| **FR-01** | Auth | System shall provide separate login portals for Citizens (`POST /api/auth/citizen/login`) and Government Officers (`POST /api/auth/officer/login`). |
| **FR-02** | Auth | Citizens may self-register (`POST /api/auth/citizen/register`) and receive a unique generated `Person ID` (`PER-YYYY-NNNNN`). |
| **FR-03** | Auth | Officers cannot self-register; accounts are seeded/provisioned by an Admin with a unique `Employee ID` (`EMP-<DIST>-NNN`) and district scope. |
| **FR-04** | Auth | Passwords shall be hashed using `bcrypt`; sessions use signed JWT bearer tokens with expiration. |
| **FR-05** | Family | Citizens shall register/update their own household socioeconomic data and family members; updates reset verification status for officer review. |
| **FR-06** | NAYANA AI | System shall calculate a 0–100 vulnerability score from 7 configurable weighted factors (income 25%, medical 20%, dependents 15%, employment 15%, housing 10%, disability 10%, household size 5%). |
| **FR-07** | NAYANA AI | Every assessment shall return per-factor normalized scores, weights, exact contributions, missing-field flags, limitations note, and data-derived explanation text. |
| **FR-08** | Eligibility | System shall evaluate scheme eligibility separately from vulnerability scores using configurable rules and return `eligible`, `ineligible` (with reasons), or `pending_verification`. |
| **FR-09** | Budgets | Authorized officers shall view/update district and scheme budgets, min/max assistance limits, and utilization metrics. |
| **FR-10** | Classical Opt | System shall execute Google OR-Tools MILP optimization and a baseline allocator without violating hard budget, eligibility, or min/max constraints. |
| **FR-11** | Quantum Opt | System shall construct a QUBO model, convert it to an Ising Hamiltonian, execute QAOA on a local quantum simulator, and independently validate every returned solution. |
| **FR-12** | Validation | Invalid quantum samples shall be flagged, rejected, and optionally repaired via a documented deterministic repair routine. |
| **FR-13** | Comparison | System shall persist optimization runs and compare actual measured metrics (objective value, budget utilization, fairness metrics, runtime, constraint validity). |
| **FR-14** | Fairness | System shall compute vulnerability-weighted assistance, high-vulnerability share, eligible coverage, unmet demand, and allocation Gini/disparity across groups. |
| **FR-15** | Governance | Officers shall approve, reject, or manually modify proposed allocations with mandatory recorded reasons. |
| **FR-16** | Appeals | Citizens shall submit appeals on their own applications; officers shall review, approve/deny, or request reassessment. |
| **FR-17** | Notifications | System shall emit in-app notifications on application status changes, allocation proposals, approvals, and appeal decisions. |
| **FR-18** | Reports | System shall export administrative reports in both **CSV** and **PDF** formats. |
| **FR-19** | Audit | All authentication events, weight changes, budget edits, optimization runs, overrides, and appeal actions shall be appended to `audit_logs`. |

## 3. Non-Functional Requirements

| ID | Category | Target |
|---|---|---|
| **NFR-01** | Security | Strict RBAC; parameterized SQLAlchemy ORM queries; zero passwords/secrets in responses or logs; CORS restricted via env vars. |
| **NFR-02** | Privacy | Citizens only read/write own records; officers restricted to authorized district unless `role=admin`. |
| **NFR-03** | Performance | Standard API responses < 300ms; OR-Tools optimization for 120 families < 2s; QAOA simulator scoped cleanly (4–8 qubits default) to return in interactive time. |
| **NFR-04** | Modularity | Strict package isolation between `ai/nayana/`, `optimization/classical/`, and `optimization/quantum/`. |
| **NFR-05** | Reliability | Comprehensive input validation (Pydantic), structured HTTP errors, graceful fallbacks, and automated pytest suite. |
| **NFR-06** | Usability | Responsive Navy/White/Teal civic-tech UI supporting desktop, tablet, and mobile viewports with accessible contrast and clear states. |

## 4. Use-Case Summary

```mermaid
flowchart LR
    C["Citizen (Person ID)"] --> C1["Register & Login"]
    C --> C2["Register Family Profile"]
    C --> C3["Apply for Welfare Scheme"]
    C --> C4["Track Status & View Explanation"]
    C --> C5["Submit Appeal"]

    O["Government Officer (Employee ID)"] --> O1["District Login & Dashboard"]
    O --> O2["Verify Documents & Applications"]
    O --> O3["Review NAYANA Assessment"]
    O --> O4["Manage Scheme Eligibility & Budgets"]
    O --> O5["Run OR-Tools & QAOA Optimizers"]
    O --> O6["Compare Results & Fairness Metrics"]
    O --> O7["Approve / Override & Resolve Appeals"]
    O --> O8["Export PDF / CSV Reports"]
```

# NYAYASETU — Product Requirements Document (PRD)

**Product:** NYAYASETU (Equity-First Welfare Subsidy Allocator)  
**AI Assessment Module:** NAYANA  
**Version:** 1.0  
**Date:** December 2026  

---

## 1. Product Vision & Goals

NYAYASETU enables government welfare departments to distribute limited subsidies fairly, transparently, and defensibly by evaluating **multidimensional household vulnerability** instead of rigid single-threshold income cutoffs, separating **vulnerability scoring** from **statutory scheme eligibility**, and comparing **classical optimization (Google OR-Tools)** against **quantum-assisted optimization (IBM Qiskit QAOA simulator)** under mandatory **human review and citizen appeal safeguards**.

### Success Metrics
- Zero hard-budget violations across all approved optimization recommendations.
- 100% of vulnerability scores backed by exact, inspectable factor-wise contributions.
- Zero automatic rejections caused solely by AI vulnerability scores.
- Complete RBAC isolation between citizens (Person ID) and district-scoped welfare officers (Employee ID).
- Measured (non-fabricated) comparison between Baseline, Classical OR-Tools, and Qiskit QAOA simulator runs.

---

## 2. Personas & Stakeholders

| Persona | Portal | Identifier | Primary Goals |
|---|---|---|---|
| **Citizen / Applicant** | Citizen Portal | Unique `Person ID` (e.g., `PER-2026-00001`) | Register account & family, apply for welfare schemes, track status, read understandable score/eligibility explanations, submit appeals, receive notifications. |
| **Government Welfare Officer** | Officer Portal | Unique `Employee ID` (e.g., `EMP-DEL-001`) | Review district applications, inspect/verify NAYANA scores, manage scheme rules & budgets, run classical & quantum optimizations, compare fairness metrics, approve/override allocations with recorded rationale, resolve appeals, export PDF/CSV reports. |
| **System Administrator** | Officer Portal (Admin role) | Unique `Employee ID` (`role=admin`) | Provision officer accounts, manage global NAYANA scoring weights & thresholds, oversee cross-district audit logs. |

---

## 3. Core Product Capabilities (MVP + Full Scope)

1. **Dual Portal Authentication** — Completely separated landing page entry points for Citizens (self-registration + login + password recovery) and Government Welfare Officers (admin-provisioned login only; no self-signup as officer).
2. **Citizen & Family Registry** — Household income, size, dependents, elderly dependents, medical expenses, disability needs, employment status, housing condition, and optional documentation flags.
3. **NAYANA Explainable AI Module** — Configurable 7-factor weighted scoring (0–100), tier classification (Very High / High / Moderate / Lower), exact point contribution breakdown, missing-data warnings, limitations notice, and exploratory scikit-learn peer-group profiling.
4. **Independent Eligibility Engine** — Per-scheme configurable rules (income ceiling, district match, medical/disability/housing conditions, document verification). Produces `Eligible`, `Ineligible` (with clear reasons), or `Pending Verification`.
5. **District & Scheme Budget Management** — Track available, allocated, remaining funds, min/max per-family limits, and beneficiary caps.
6. **Classical Optimization (Google OR-Tools)** — Equity-adjusted MILP solver + Baseline equal/proportional allocator for comparison.
7. **Quantum Optimization (IBM Qiskit + QAOA)** — Independent QUBO → Ising → QAOA simulator pipeline with independent constraint validator and repair protocol.
8. **Classical vs. Quantum Comparison & Fairness Analytics** — Real measured objective value, budget utilization, execution time, constraint pass/fail, high-vulnerability share, Gini/disparity index, coverage, and unmet demand.
9. **Human Review, Overrides & Appeals** — Approve/reject/modify recommended allocations with mandatory reasons; citizen appeal filing & officer adjudication; immutable audit logs.
10. **Reports & Export** — PDF and CSV downloads for applicants, vulnerability assessments, eligibility, budgets, allocations, optimization comparisons, fairness analysis, and appeals.

---

## 4. Non-Goals & Ethical Boundaries
- **No real citizen PII** in demonstration datasets.
- **No black-box auto-rejection** of citizens based on AI scores.
- **No fabricated quantum advantage claims**; QAOA explicitly states simulator execution.
- **No open self-registration** for government officer accounts.

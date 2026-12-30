# NYAYASETU: Equity-First Welfare Subsidy Allocator
## Research Analyst Report — Problem Analysis, Existing Systems & Proposed Quantum-AI Governance Architecture

**Document Type:** Phase 1 Research Analyst Report (Editable Markdown Source)  
**Project Name:** NYAYASETU — Equity-First Welfare Subsidy Allocator  
**AI Assessment Module:** NAYANA (Explainable Multidimensional Vulnerability Assessment)  
**Domain:** Quantum AI in Governance  
**Tagline:** *"Bridging the gap between welfare needs and fair distribution."*  
**Date:** December 2026  

---

## 1. Introduction

Public welfare subsidies represent one of the primary fiscal instruments used by governments to protect low-income and shock-prone households from acute deprivation. However, welfare departments consistently operate under **binding budget constraints**: total eligible demand regularly exceeds available district- and scheme-level funds. Consequently, the quality of social protection depends not only on how much money is budgeted, but on **who is identified as vulnerable**, **how eligibility is verified**, and **how limited funds are distributed among competing eligible families**.

Traditional welfare delivery pipelines often rely on rigid single-threshold income cutoffs, static periodic censuses, or discretionary local lists. While administratively straightforward, these approaches routinely produce both **exclusion errors** (leaving genuinely vulnerable households without support) and **inclusion errors** (directing scarce funds to comparatively better-off households).

**NYAYASETU** (*Equity-First Welfare Subsidy Allocator*) is a research-driven, full-stack government welfare platform designed to support transparent, auditable, and equity-first resource allocation. It explicitly decouples four critical responsibilities:

1. **NAYANA Vulnerability Assessment** — an explainable, configurable multidimensional scoring engine evaluating household need independently of official scheme approval.
2. **Scheme-Specific Eligibility Verification** — rule-based checks ensuring applicants meet statutory criteria (district residency, document verification, scheme ceilings/conditions) without allowing an AI score to auto-reject anyone.
3. **Budget-Constrained Allocation Optimization** — separate **classical optimization (Google OR-Tools)** and **quantum-assisted optimization (IBM Qiskit QAOA on a simulator)** engines recommending fair fund distributions, each independently validated against hard constraints.
4. **Human-in-the-Loop Governance & Recourse** — mandatory officer review, manual override with logged rationale, citizen application tracking, appeals, and full audit trails.

---

## 2. Background of Government Welfare Distribution

In developing economies and federal governance systems—exemplified by India's social protection architecture—welfare distribution spans food subsidies (e.g., the Public Distribution System under the National Food Security Act, 2013), housing grants, health protection, old-age/disability pensions, and targeted cash transfers. Funds typically flow through a multi-tier hierarchy:

1. **National / State Policy Tier:** Establishes scheme rules, statutory income/deprivation thresholds, and macro fiscal allocations.
2. **District Administration Tier:** Receives capped district- and scheme-wise budgets, verifies citizen applications, prioritizes eligible applicants, and approves disbursements.
3. **Household / Citizen Tier:** Registers socioeconomic profiles, submits supporting documentation, receives subsidy notifications, and exercises grievance redressal rights when excluded.

Historically, identification evolved from **BPL (Below Poverty Line) censuses** (1992, 1997, 2002) using proxy scoring, toward the **Socio-Economic Caste Census (SECC 2011)** using automatic inclusion and automatic exclusion criteria, and more recently toward **multidimensional poverty monitoring** championed by NITI Aayog, the Oxford Poverty and Human Development Initiative (OPHI), and UNDP using the **Alkire-Foster methodology** (Alkire & Foster, 2011; NITI Aayog, 2023).

Despite major macro-level progress—for instance, India's National MPI review documented a drop in multidimensional poverty headcount from 29.17% (2013–14) to 11.28% (2022–23)—operational **household-level targeting and district-level budget allocation** remain fraught with measurement gaps, rigid cutoffs, and opacity.

---

## 3. Existing System Analysis

Existing welfare allocation methodologies generally fall into five categories documented by Coady, Grosh, and Hoddinott (2004) and the World Bank (2008, 2022):

| Methodology | Mechanism | Primary Strengths | Structural Limitations |
|---|---|---|---|
| **Means Testing** | Direct verification of household income against a fixed cutoff. | Conceptually direct; aligns with tax/salary records where formal employment exists. | Informal income is hard to verify; ignores cost shocks (medical, disability, dependents); creates sharp "cliff effects." |
| **Proxy Means Testing (PMT)** | Statistical regression predicting welfare from observable assets (housing, vehicles, appliances). | Lower verification cost than income audits in informal economies. | Static survey lag; high Type I exclusion error for shock-affected households; opaque regression weights. |
| **Categorical / Automatic Criteria** | Eligibility tied to demographic category, occupation, or binary asset ownership (e.g., SECC automatic exclusions). | Reduces arbitrary local discretion in clear-cut cases. | Overly rigid binary rules (e.g., owning a modest asset disqualifies a household facing catastrophic medical debt). |
| **First-Come / Proportional Rationing** | Equal flat grants or chronological approval until budget runs out. | Simple to administer and communicate. | Ignores severity of need; rewards digitally literate/early applicants; leaves high-vulnerability late applicants unfunded. |
| **Community-Based Targeting** | Local committees rank households subjectively. | Captures local knowledge invisible in surveys. | Vulnerable to elite capture, social bias, and inconsistent standards across districts. |

---

## 4. Problem Identification

Welfare departments face a **dual technical and governance challenge**:

1. **Assessment Fidelity Problem:** How to measure *actual household vulnerability* when two families with identical nominal incomes have vastly different financial burdens (e.g., a 2-member healthy household vs. a 6-member household with chronic medical expenses, elderly dependents, and a member with disability)?
2. **Constrained Fair Allocation Problem:** When a district's eligible demand totals more than its sanctioned budget (e.g., ₹25 lakh demand vs. ₹12 lakh budget), how should officers decide *who receives how much* so that funds prioritize severe vulnerability while respecting scheme rules, minimum/maximum assistance caps, and horizontal/vertical equity?
3. **Accountability & Trust Problem:** Citizens rarely understand *why* they were ranked lower or denied assistance, and officers lack interactive tools to audit algorithmic bias, compare optimization trade-offs, or document overrides transparently.

---

## 5. Inclusion Errors (Type II Errors / Leakage)

An **inclusion error** occurs when a comparatively non-vulnerable or ineligible household receives subsidized welfare funds intended for disadvantaged populations.

### How Inclusion Errors Occur
- **Under-reported informal income:** Households with diversified informal earnings or unrecorded remittances appear below rigid income cutoffs.
- **Stale registries:** Families whose socioeconomic status improved years ago remain enrolled because lists are infrequently refreshed.
- **Flawed proxies or elite capture:** Weak verification or local discretion allows ineligible households to satisfy checklist criteria.
- **Optimization blindness:** Flat allocation rules distribute equal subsidies to borderline-eligible and severely deprived households alike, wasting scarce fiscal headroom.

### Policy Impact
Every unit of budget absorbed by an inclusion error directly reduces the fiscal pool available for genuinely deprived families, eroding public trust and fiscal efficiency.

---

## 6. Exclusion Errors (Type I Errors / Undercoverage)

An **exclusion error** occurs when a genuinely vulnerable, deserving household fails to receive welfare assistance. In welfare economics, Type I errors carry **asymmetric social cost**: depriving a distressed family of food, healthcare, or housing support can trigger irreversible hardship, debt traps, or intergenerational poverty.

### How Exclusion Errors Occur
- **Single-threshold "cliff effects":** A household earning just above an arbitrary annual income limit is excluded even if catastrophic medical bills or multiple dependents drive its effective disposable income far below poverty levels.
- **Dynamic shock blindness:** Sudden job loss, crop failure, illness, or disability is not captured by decennial or infrequent censuses (World Bank, 2022).
- **Binary asset traps:** Automatic exclusion based on owning a minor asset overlooks acute current liabilities.
- **Technocratic & documentation barriers:** Biometric failures, connectivity issues, and lack of recourse mechanisms exclude marginalized citizens (documented in Indian PDS/SECC critiques).
- **Budget exhaustion under naive queuing:** First-come, first-served allocation exhausts funds before high-vulnerability households in remote areas apply.

---

## 7. Root Causes

1. **Unidimensional Measurement:** Equating welfare strictly with gross nominal income rather than multidimensional vulnerability (Alkire & Foster, 2011; Sahu & Mahamallik, 2011).
2. **Conflation of Need Scoring and Legal Eligibility:** Treating a single opaque score as both a vulnerability ranking and an automatic rejection switch.
3. **Lack of Mathematical Optimization in Budgeting:** Manual spreadsheets or flat-grant rules fail to systematically balance equity, coverage, and hard budget caps.
4. **Absence of Explainability & Recourse:** Black-box scoring undermines citizen appeals and administrative defensibility.
5. **Fragmented Data & Audit Trails:** Disconnected records make it difficult to track budget utilization, manual overrides, and subgroup disparities.

---

## 8. Limitations of Existing Approaches

- **Static Thresholds:** Cannot adapt to district-level cost variations, household composition, or changing scheme priorities without legislative overhaul.
- **Opaque Scoring:** Proxy regression models rarely explain factor-by-factor contributions in plain language intelligible to citizens and officers.
- **No Trade-off Visibility:** Traditional systems cannot show policymakers the concrete trade-off between maximizing total beneficiaries (breadth) versus maximizing support to the worst-off (depth/equity).
- **Weak Human-in-the-Loop Controls:** Either decisions are wholly manual (inconsistent, slow) or overly automated (risking unjustified exclusion without review).
- **Limited Exploration of Emerging Combinatorial Solvers:** Constrained multi-tier welfare allocation is fundamentally a combinatorial optimization problem, yet public-sector tooling rarely benchmarks exact classical solvers alongside emerging quantum-inspired / QAOA formulations.

---

## 9. Research Gaps

From our literature review, five clear research and engineering gaps motivate NYAYASETU:

1. **Gap 1 — Modular Separation of Vulnerability AI and Eligibility Rules:** Much applied literature collapses poverty prediction and program eligibility into a single classifier. Policy-safe systems must separate *multidimensional need scoring* from *statutory rule verification*.
2. **Gap 2 — Actionable Explainability for Non-Technical Stakeholders:** Fairness research emphasizes parity metrics, yet fewer operational platforms translate exact mathematical factor weights and missing-data caveats into citizen- and officer-facing explanations.
3. **Gap 3 — Equity-Aware Constrained Optimization Under Tight Budgets:** Most targeting papers focus on *classification accuracy* (who is poor) rather than *budget-constrained allocation optimization* (how much assistance each eligible household should receive under min/max caps and equity objectives).
4. **Gap 4 — Honest Classical vs. Quantum Benchmarking:** Quantum optimization papers demonstrate QUBO/QAOA on toy Max-Cut or portfolio graphs (Farhi et al., 2014; Lucas, 2014), but rarely embed them inside a realistic governance workflow with **independent constraint validation**, repair logic, and transparent head-to-head comparison against Google OR-Tools—without inflating claims of quantum advantage.
5. **Gap 5 — End-to-End Governance Safeguards:** Open, reproducible full-stack blueprints integrating dual citizen/officer RBAC, audit logging, manual override justification, appeals, and synthetic datasets remain scarce.

---

## 10. Proposed NYAYASETU Solution

**NYAYASETU** bridges these gaps through a clean, layered, privacy-preserving governance platform connecting two distinct portals:

- **Citizen Portal (Unique Person ID):** Self-registration, household profile submission, welfare scheme applications, real-time status tracking, transparent score explanations (where appropriate), in-app notifications, and formal appeal submission.
- **Government Welfare Officer Portal (Unique Employee ID, Admin-Provisioned):** District-scoped RBAC dashboard for application verification, NAYANA vulnerability review, configurable scoring weights and scheme eligibility rules, district/scheme budget management, classical OR-Tools optimization, independent Qiskit QAOA quantum optimization, head-to-head comparison and fairness analytics, human approval/override with mandatory justification, appeal adjudication, and PDF/CSV reporting.

### Core Architectural Principle: Strict Decoupling
- **NAYANA AI Module** (`backend/app/ai/nayana/`) is completely independent of **Quantum Optimization** (`backend/app/optimization/quantum/`) and **Classical Optimization** (`backend/app/optimization/classical/`).
- **Vulnerability Score ≠ Eligibility Status.** A low vulnerability score never automatically rejects a household, and a high score never bypasses statutory scheme requirements.
- **Human Final Authority.** Optimization modules generate *recommended* allocations only; authorized government officers retain final approval authority.

---

## 11. Role of AI in Vulnerability Assessment (NAYANA)

Drawing on the Alkire-Foster dual-cutoff counting philosophy and Sahu & Mahamallik's (2011) vulnerability-centric approach, **NAYANA** evaluates household vulnerability across **seven configurable dimensions**:

| Assessment Factor | Demonstration Weight | Rationale |
|---|---:|---|
| Household Income (per-capita / burden-adjusted) | 25% | Baseline financial capacity relative to regional poverty benchmarks. |
| Medical Expenses (share of income & absolute burden) | 20% | Captures catastrophic health shocks invisible to gross income tests. |
| Dependents (children & elderly ratio) | 15% | Reflects non-earning care burden per household. |
| Employment Instability | 15% | Captures irregular, seasonal, unemployed, or informal livelihood risk. |
| Housing Conditions | 10% | Tracks structural deprivation (kutcha, semi-pucca, homelessness, sanitation). |
| Disability-Related Needs | 10% | Accounts for specialized care, mobility, and earning constraints. |
| Household Size | 5% | Reflects baseline consumption scale pressure. |

> **Governance Disclaimer:** These weights are transparent **initial demonstration assumptions**, not validated government policy. Authorized officers can configure weights and vulnerability tier thresholds (default: 80–100 Very High, 60–79 High, 40–59 Moderate, 0–39 Lower).

### Mathematical Formulation
For family $i$ and factor $j \in \{1,\dots,7\}$ with normalized risk score $s_{ij} \in [0, 100]$ and configured weight $w_j$ ($\sum_j w_j = 1$):

$$V_i = \sum_{j=1}^{7} w_j \cdot s_{ij}, \qquad C_{ij} = w_j \cdot s_{ij}$$

where $V_i \in [0, 100]$ is the composite vulnerability score and $C_{ij}$ is the exact point contribution of factor $j$. NAYANA additionally computes:
- **Deterministic Data Completeness** (flagging missing or unverified fields rather than silently imputing).
- **Scikit-learn Analytical Benchmark** (standardized clustering / unsupervised peer-group profiling on the synthetic cohort, clearly labelled as exploratory rather than a ground-truth supervised predictor).
- **Exact Factor-Level Explanations** generated directly from $\{s_{ij}, w_j, C_{ij}\}$—zero fabricated text.

---

## 12. Role of Classical Optimization (Google OR-Tools)

NYAYASETU formulates district/scheme welfare fund distribution as a **Mixed-Integer Linear Program (MILP)** solved via **Google OR-Tools (`CBC`)**, benchmarked against a **Baseline Proportional / Equal-Share Allocator**:

Let $E$ be the set of *scheme-eligible* applicants in the selected district/scheme, $B$ the available budget, $v_i \in [0, 100]$ the NAYANA vulnerability score, $r_i$ the requested assistance, and $[L_i, U_i]$ the scheme minimum/maximum limits (with binary selection variable $y_i \in \{0, 1\}$ and continuous/integer assistance variable $a_i$):

$$\max_{y, a} \sum_{i \in E} \left( \frac{v_i}{100} \right)^{\alpha} a_i + \lambda \sum_{i \in E} \frac{v_i}{100} y_i$$

subject to:
- **Hard Budget Constraint:** $\sum_{i \in E} a_i \le B$
- **Semi-Continuous Bounds:** $L_i y_i \le a_i \le \min(U_i, r_i) \cdot y_i \quad \forall i \in E$
- **Eligibility Guarantee:** $a_i = 0$ for all $i \notin E$
- **Equity Exponent ($\alpha \ge 1$):** Rewards directing incremental funds toward higher-vulnerability households rather than maximizing headcount alone.

OR-Tools yields globally optimal (or proven near-optimal) recommendations within milliseconds for district-scale cohorts of 100–10,000+ households, reporting objective value, utilization %, unmet demand, execution time, and exact constraint pass/fail verification.

---

## 13. Role of Quantum Optimization (IBM Qiskit & QAOA)

To rigorously investigate **Quantum AI in Governance** without overclaiming hardware readiness, NYAYASETU implements a **separate quantum optimization module** built on **IBM Qiskit** and **Qiskit Optimization** using the **Quantum Approximate Optimization Algorithm (QAOA)** (Farhi, Goldstone, & Gutmann, 2014) executed on a local **quantum statevector/sampler simulator**.

### QUBO & Ising Formulation (Following Lucas, 2014)
Because near-term simulators scale exponentially ($2^n$ statevector dimension), a focused sub-problem of $m$ prioritized eligible applicants is encoded using binary decision variables $x_i \in \{0, 1\}$ (granting a discrete assistance tier $g_i$ within scheme limits to family $i$):

$$\min_{x \in \{0,1\}^m} \; -\sum_{i=1}^{m} u_i x_i + P \left( \sum_{i=1}^{m} \tilde{g}_i x_i - \tilde{B} \right)^2$$

(or equivalently with slack bits for inequality $\sum_i \tilde{g}_i x_i \le \tilde{B}$). Here $u_i$ is the equity-adjusted utility derived from NAYANA's vulnerability score, $\tilde{g}_i$ and $\tilde{B}$ are discretized integer grant units and budget units, and $P > \max_i u_i$ is a penalty coefficient discouraging budget violations.

Using `QuadraticProgramToQubo` and `.to_ising()`, the QUBO maps to a Pauli-$Z$ **Cost Hamiltonian** $H_C = \sum_i h_i Z_i + \sum_{i<j} J_{ij} Z_i Z_j$. QAOA prepares the parameterized state:

$$|\psi(\boldsymbol{\gamma}, \boldsymbol{\beta})\rangle = \prod_{k=1}^{p} e^{-i \beta_k H_B} e^{-i \gamma_k H_C} |+\rangle^{\otimes n}$$

optimized classically via COBYLA to minimize $\langle \psi | H_C | \psi \rangle$.

### Mandatory Independent Validation & Honesty Clause
- **No Blind Trust:** Every sampled bitstring returned by QAOA is independently audited against (1) hard budget ceiling, (2) eligibility, (3) min/max assistance bounds, and (4) scheme restrictions.
- **Repair Protocol:** If a raw QAOA sample violates a hard constraint (due to finite penalty strength, shallow depth $p$, or shot noise), the validator marks the raw result as **Invalid/Rejected**, logs the violation explicitly, and applies a deterministic greedy repair procedure—never presenting an invalid solution as approved.
- **No False Quantum Advantage Claims:** On small simulator instances, classical OR-Tools is typically faster and exact. The comparison dashboard displays **actual measured** objective values, execution times, fairness metrics, and constraint pass/fail status, clearly labelling QAOA as **Simulator-Based Experimental Execution**.

---

## 14. Expected Outcomes

1. **Reduced Exclusion & Inclusion Risks (Demonstrated on Synthetic Cohorts):** Multidimensional vulnerability scoring surfaces high-medical-cost, high-dependent, and unstable-employment households that rigid single-income cutoffs miss.
2. **Transparent, Defensible Welfare Decisions:** Exact factor-level explanations replace opaque scores; every officer approval, override, and appeal resolution is immutably logged.
3. **Budget-Safe Optimization:** Zero hard-budget violations across all approved recommendations, with quantifiable equity metrics (high-vulnerability budget share, vulnerability-weighted coverage, Gini/disparity indicators, unmet demand).
4. **Evidence-Based Classical vs. Quantum Evaluation:** Reproducible benchmarks documenting real trade-offs, QAOA circuit depth/qubit scaling constraints, and practical governance readiness.
5. **Reusable Civic-Tech Architecture:** Clean separation of concerns enabling future extension to verified government APIs, multi-district hierarchies, and real quantum hardware backends (e.g., IBM Quantum Runtime) when scaled and validated.

---

## 15. References

1. Alkire, S., & Foster, J. (2011). *Counting and multidimensional poverty measurement.* Journal of Public Economics, 95(7–8), 476–487. https://doi.org/10.1016/j.jpubeco.2010.11.006
2. Coady, D., Grosh, M., & Hoddinott, J. (2004). *Targeting of Transfers in Developing Countries: Review of Lessons and Experience.* World Bank / IFPRI. https://hdl.handle.net/10986/14902
3. Farhi, E., Goldstone, J., & Gutmann, S. (2014). *A Quantum Approximate Optimization Algorithm.* arXiv:1411.4028. https://arxiv.org/abs/1411.4028
4. Google Developers. *OR-Tools: Linear and Mixed-Integer Optimization.* https://developers.google.com/optimization
5. Grosh, M., del Ninno, C., Tesliuc, E., & Ouerghi, A. (2008). *From Protection to Promotion: The Design and Implementation of Effective Safety Nets.* World Bank. https://www.worldbank.org/
6. Lucas, A. (2014). *Ising formulations of many NP-complete problems.* Frontiers in Physics, 2, 5. https://doi.org/10.3389/fphy.2014.00005
7. NITI Aayog, Government of India (2023). *National Multidimensional Poverty Index: A Progress Review 2023.* https://www.niti.gov.in/
8. Oxford Poverty and Human Development Initiative (OPHI) & UNDP. *Global Multidimensional Poverty Index.* https://ophi.org.uk/
9. Qiskit Community. *Qiskit Optimization & Best Practices.* https://github.com/qiskit-community/qiskit-optimization
10. Sahu, G. B., & Mahamallik, M. (2011). *Identification of the Poor: Errors of Exclusion and Inclusion.* Economic and Political Weekly, 46(09). https://www.epw.in/
11. World Bank (2011). *Poverty and Social Exclusion in India.* https://www.worldbank.org/
12. World Bank (2022). *A New Look at Old Dilemmas: Revisiting Targeting in Social Assistance.* https://www.worldbank.org/
13. World Bank Open Data. *Multidimensional Poverty Measure (MPM).* https://databank.worldbank.org/
14. Semantic Scholar / Preprint Literature on *Algorithmic Fairness and Efficiency in Targeting Social Welfare Programs at Scale* & *The Role of AI in Poverty Governance* (see `research_references.md` for catalogue IDs R-11 to R-13).

---
*End of Research Analyst Report. An exported PDF version accompanies this document at `research/research_analyst_report.pdf`.*

# NYAYASETU – Research References & Source Catalogue

**Project:** NYAYASETU (Equity-First Welfare Subsidy Allocator)  
**AI Assessment Module:** NAYANA  
**Domain:** Quantum AI in Governance  
**Last Updated:** December 2026  

> **Data Ethics & Licensing Note:** All references listed below are publicly accessible academic papers, institutional reports, or official documentation. No real citizens' sensitive personal information (PII) has been downloaded or incorporated into this repository. Application demonstrations exclusively use programmatically generated **synthetic datasets**.

---

## 1. Multidimensional Poverty & Vulnerability Measurement

| Ref ID | Title | Authors / Institution | Date | URL / DOI | Relevance to NYAYASETU |
|---|---|---|---|---|---|
| R-01 | *Counting and multidimensional poverty measurement* | Alkire, S., & Foster, J. (*Journal of Public Economics*, 95(7–8), 476–487) | 2011 | https://doi.org/10.1016/j.jpubeco.2010.11.006 | Mathematical foundation of dual-cutoff multidimensional deprivation counting (Headcount $H$, Intensity $A$, MPI $= H \times A$) inspiring NAYANA's weighted factor framework. |
| R-02 | *National Multidimensional Poverty Index: A Progress Review 2023* | NITI Aayog, Government of India (with OPHI & UNDP) | 2023 | https://www.niti.gov.in/ | India's official sub-national MPI tracking 12 indicators across Health & Nutrition, Education, and Standard of Living using NFHS-4/5 data. Reported decline from 29.17% (2013–14) to 11.28% (2022–23) in follow-up review. |
| R-03 | *Global Multidimensional Poverty Index (MPI) Data Center* | Oxford Poverty and Human Development Initiative (OPHI) & UNDP | Ongoing | https://ophi.org.uk/ | Publicly accessible national/subnational MPI tables and methodology documentation for benchmarking synthetic vulnerability distributions. |
| R-04 | *Multidimensional Poverty Measure (MPM)* | World Bank Open Data / Databank | Ongoing | https://databank.worldbank.org/ | Cross-country multidimensional indicators linking monetary poverty, education, and infrastructure access. |

---

## 2. Welfare Targeting, Inclusion Errors & Exclusion Errors

| Ref ID | Title | Authors / Institution | Date | URL / DOI | Relevance to NYAYASETU |
|---|---|---|---|---|---|
| R-05 | *Targeting of Transfers in Developing Countries: Review of Lessons and Experience* | Coady, D., Grosh, M., & Hoddinott, J. (World Bank / IFPRI) | 2004 | https://hdl.handle.net/10986/14902 (DOI: `10.1596/0-8213-5769-7`) | Seminal taxonomy of targeting mechanisms (means test, proxy means test, categorical, geographic, community-based) and trade-offs between inclusion and exclusion errors. |
| R-06 | *Identification of the Poor: Errors of Exclusion and Inclusion* | Sahu, G. B., & Mahamallik, M. (*Economic and Political Weekly*, 46(09)) | Feb 2011 | https://www.epw.in/ | Empirical analysis using NSSO 2004–05 data showing discrepancies between estimated poverty and BPL card allocation; proposes vulnerability-based criteria to reduce exclusion errors. |
| R-07 | *Poverty and Social Exclusion in India* | World Bank | 2011 | https://www.worldbank.org/ | Multi-volume diagnostic on structural exclusion, safety net leakage, and access barriers among marginalized groups in India. |
| R-08 | *A New Look at Old Dilemmas: Revisiting Targeting in Social Assistance* | World Bank | 2022 | https://www.worldbank.org/ | Modern reassessment of Proxy Means Tests (PMTs), dynamic poverty shocks, and emerging digital/ML targeting approaches alongside human-centered safeguards. |
| R-09 | *From Protection to Promotion: The Design and Implementation of Effective Safety Nets* | Grosh, M., del Ninno, C., Tesliuc, E., & Ouerghi, A. (World Bank) | 2008 | https://www.worldbank.org/ | Operational guidance on budget-constrained transfer design, eligibility verification, grievance redressal, and appeals. |
| R-10 | *National Food Security Act (NFSA) & Socio-Economic Caste Census (SECC 2011)* | Government of India / PIB | 2011 / 2013 | https://pib.gov.in/ | Policy context for India's shift from BPL scoring to automatic inclusion/exclusion deprivation criteria and legal entitlement frameworks. |

---

## 3. Fairness-Aware Machine Learning & AI in Public Policy

| Ref ID | Title | Authors / Institution | Date | URL / DOI | Relevance to NYAYASETU |
|---|---|---|---|---|---|
| R-11 | *Algorithmic Fairness and Efficiency in Targeting Social Welfare Programs at Scale* | Indexed via Semantic Scholar | Recent | https://www.semanticscholar.org/ | Demonstrates that fairness constraints (e.g., error-rate parity across urban/rural or demographic subgroups) can be embedded in welfare targeting with minimal efficiency loss; advocates interactive decision-support platforms over black-box automation. |
| R-12 | *Fairness-Aware Machine Learning Models for Reducing Algorithmic Inequality in Social Welfare Systems* | ResearchGate / Preprint literature | Recent | https://www.researchgate.net/ | Categorizes pre-processing, in-processing, and post-processing fairness interventions to mitigate disparate exclusion rates. |
| R-13 | *The Role of Artificial Intelligence in Poverty Governance* (Systematic Review) | Preprints.org | Recent | https://www.preprints.org/ | Highlights governance guardrails required for AI in social protection: explainability, data governance, human-in-the-loop review, and recourse mechanisms. |

---

## 4. Classical Optimization & Operations Research

| Ref ID | Title | Authors / Institution | Date | URL / DOI | Relevance to NYAYASETU |
|---|---|---|---|---|---|
| R-14 | *Google OR-Tools Documentation (Linear & Mixed-Integer Optimization)* | Google Developers | Ongoing | https://developers.google.com/optimization | Official reference for `pywraplp` (CBC/SCIP MILP solvers) and knapsack/resource-allocation formulations used in NYAYASETU's classical allocator. |

---

## 5. Quantum Optimization, QUBO & QAOA

| Ref ID | Title | Authors / Institution | Date | URL / DOI | Relevance to NYAYASETU |
|---|---|---|---|---|---|
| R-15 | *A Quantum Approximate Optimization Algorithm* | Farhi, E., Goldstone, J., & Gutmann, S. (MIT / arXiv) | Nov 2014 | https://arxiv.org/abs/1411.4028 | Introduces QAOA: hybrid variational quantum-classical ansatz alternating cost Hamiltonian $U(C,\gamma)$ and mixer Hamiltonian $U(B,\beta)$ for combinatorial optimization. |
| R-16 | *Ising formulations of many NP-complete problems* | Lucas, A. (*Frontiers in Physics*, 2, 5) | Feb 2014 | https://doi.org/10.3389/fphy.2014.00005 | Canonical mapping blueprint translating constrained binary optimization problems (including knapsack/resource allocation) into QUBO and Ising Hamiltonians using quadratic penalty terms. |
| R-17 | *Qiskit Optimization Documentation & Repository* | qiskit-community (IBM Quantum ecosystem) | Ongoing | https://github.com/qiskit-community/qiskit-optimization | Programmatic translation of `QuadraticProgram` → QUBO → Ising Pauli-Z operators for hybrid variational solvers. |
| R-18 | *Qiskit Best Practices for Quantum Optimization* | qiskit-community | Ongoing | https://github.com/qiskit-community/qopt-best-practices | Reference workflows for QAOA parameter tuning, ansatz depth selection, and practical NISQ simulator limitations. |

---

## 6. Publicly Accessible Datasets (Reference Only — Not Used as Citizen PII)

| Dataset | Publisher | Access | Notes |
|---|---|---|---|
| Global Multidimensional Poverty Index (MPI) | OPHI / UNDP / Humanitarian Data Exchange (HDX) | Public CSV/Excel | Aggregated country/subnational statistics (`https://humdata.org/`). |
| World Bank WDI & MPM | World Bank Open Data | Public CSV/API | Macro-level multidimensional poverty indicators (`https://databank.worldbank.org/`). |
| DHS / NFHS-4 & NFHS-5 Microdata | DHS Program / IIPS / MoHFW India | Registration required | Restricted researcher access; **not downloaded** into NYAYASETU to avoid redistribution/compliance issues. |
| NYAYASETU Synthetic Dataset (`synthetic_families.csv`) | NYAYASETU Project | Local generated | 120 realistic synthetic households generated via deterministic seed (`42`) covering diverse income, medical, dependent, disability, employment, and housing profiles across 3 districts. |

---

## 7. Archival Policy for `research/research_papers/`

In compliance with copyright and publisher licensing:
- Open-access preprints (e.g., Farhi et al. 2014 `arXiv:1411.4028`, Lucas 2014 `Frontiers in Physics` CC-BY) may be archived locally when network access permits.
- Paywalled or publisher-copyrighted works (e.g., *Journal of Public Economics*, *EPW*) are cited via DOI/URL only and are **not** illegally mirrored.

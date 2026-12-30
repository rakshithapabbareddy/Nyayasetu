# Datasets Directory

## Data Privacy & Ethics Policy
**No real citizens' personal or sensitive data is stored or used anywhere in NYAYASETU.**

### Public Reference Datasets (External Links)
- **Global MPI (OPHI/UNDP):** https://humdata.org/ and https://ophi.org.uk/
- **World Bank MPM / WDI:** https://databank.worldbank.org/
- **India NFHS / DHS Program (registration required, not redistributed):** https://dhsprogram.com/

### Synthetic Demonstration Dataset
When `backend/app/database/seed.py` runs, it deterministically generates **120 synthetic families** (seed=42) across **3 districts** and **4 welfare schemes** and also exports `synthetic_families.csv` into this directory for offline auditability and reproducible benchmarking.

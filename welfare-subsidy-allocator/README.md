# NyayaSetu — Welfare Subsidy Allocator (Vercel-Ready Frontend)

This folder (`welfare-subsidy-allocator`) contains the complete, standalone **React 18 + Vite + Tailwind CSS** frontend for **NyayaSetu — Equity-First Welfare Subsidy Allocator**, configured cleanly for **Vercel** deployment.

> **Important Backend Note:** The frontend connects to the separate **Python FastAPI** backend (`../backend`, containing SQLAlchemy, Google OR-Tools CP-SAT, and IBM Qiskit QAOA). Because OR-Tools and Qiskit exceed Vercel's serverless Python bundle limits, deploy `backend/` separately (e.g., **Render, Railway, Fly.io, or Google Cloud Run**) and set `VITE_API_BASE_URL` in Vercel.

---

## Vercel Deployment Settings

1. Upload or connect this **exact folder** (`welfare-subsidy-allocator`) in Vercel.
2. Confirm settings (auto-detected via `vercel.json`):
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add Environment Variable in Vercel (**Project Settings → Environment Variables**):
   - **Name:** `VITE_API_BASE_URL`
   - **Value:** `https://<your-backend-host>/api`
4. On your deployed FastAPI backend, include your Vercel URL in `CORS_ORIGINS`:
   - `CORS_ORIGINS=https://<your-project>.vercel.app,http://localhost:5173,http://127.0.0.1:5173`
5. Deploy and verify connectivity at:
   - `https://<your-project>.vercel.app/backend-test`

---

## Local Development

```bash
npm install
npm run dev
```

For production build check:

```bash
npm run build
npm run preview
```

---

## What's Included

- Complete public portal: Homepage, About, 18-Scheme Catalogue (`myScheme` categories), Eligibility Preview, Contact & West Godavari Hospital Directory, Backend Connection Test (`/backend-test`).
- Dual authentication: Citizen Login/Register (English & తెలుగు) and Navy/White Split-Screen Government Welfare Officer Login (`EMP-WGD-ADM-001` / `Admin@123`).
- Citizen Portal: Privacy notice, 6-step Family Registration + Confirmation Gate, Scheme Applications, Application Tracking, Profile.
- Government Revenue Officer Portal (10 sidebar items): Overview Dashboard, Document Verification Console (5-step workflow + medical certificate check + Audit Log), Priority & Review, NAYANA AI Scores, Scheme Rules, District Budgets, OR-Tools Optimizer, Qiskit QAOA (Simulation), Reports & Audit, Profile.
- Persistent floating **NyayaSetu AI Welfare Assistant** across all routes.
- Official NyayaSetu logo at `public/nyayasetu-logo.jpg`.
- `vercel.json` with SPA fallback rewrites and security headers.

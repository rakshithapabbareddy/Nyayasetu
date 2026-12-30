import { useEffect, useState } from 'react'
import { Download, FileSpreadsheet, FileText, History, ClipboardList, Wallet } from 'lucide-react'
import { api, downloadReport, formatINR } from '../../services/api'
import { Alert, PageHeader, StatusBadge } from '../../components/UI'

const REPORTS = [
  { key: 'applicants', title: 'Application Report', desc: 'Registered households, applications, income, and verification status.' },
  { key: 'vulnerability', title: 'NAYANA Vulnerability Report', desc: '8-factor equal-weight scores, priority tiers, and completeness %.' },
  { key: 'eligibility', title: 'Scheme Eligibility Report', desc: 'Independent rule-based eligibility statuses alongside reference scores.' },
  { key: 'budgets', title: 'District & Scheme Budget Report', desc: 'Available pools, committed funds, remaining balance, and grant caps.' },
  { key: 'allocations', title: 'Subsidy Allocation Report', desc: 'Recommended, approved, allocated, and paid subsidy breakdown.' },
]

export function ReportsPage() {
  const [tab, setTab] = useState('applications')
  const [apps, setApps] = useState([])
  const [subsidies, setSubsidies] = useState(null)
  const [medDemoStats, setMedDemoStats] = useState(null)
  const [logs, setLogs] = useState([])
  const [search, setSearch] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState('')

  useEffect(() => {
    api.get('/applicants').then((r) => setApps(r.data || [])).catch(() => {})
    api.get('/subsidies/tracking').then((r) => setSubsidies(r.data)).catch(() => {})
    api.get('/medical/demo-certificates').then((r) => setMedDemoStats(r.data)).catch(() => {})
    api.get('/audit-logs?limit=40').then((r) => setLogs(r.data || [])).catch(() => {})
  }, [])

  const handleExport = async (key, fmt) => {
    setBusy(`${key}-${fmt}`)
    setMsg('')
    try {
      await downloadReport(key, fmt)
      setMsg(`Exported ${key} report as ${fmt.toUpperCase()}.`)
    } finally {
      setBusy('')
    }
  }

  const filteredApps = apps.filter((a) => {
    if (!search.trim()) return true
    const s = search.trim().toLowerCase()
    return `${a.family_code} ${a.application_code} ${a.applicant_name} ${a.scheme_name} ${a.mandal}`.toLowerCase().includes(s)
  })

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports & Audit"
        subtitle="Complete live records across applications, subsidy allocations, append-only audit history, and CSV/PDF exports."
      />
      {msg && <Alert type="success">{msg}</Alert>}

      {/* Medical Certificate Verification Summary (Demo Database Verification) */}
      {medDemoStats?.counts && (
        <div className="rounded-2xl border border-violet-200 bg-white p-4 shadow-sm space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <h2 className="font-bold text-violet-950">Medical Certificate Number Verification Summary</h2>
            <span className="rounded-full bg-amber-100 text-amber-900 px-2.5 py-0.5 text-[10px] font-bold">Demo Database Verification</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-xs">
            {[
              { label: 'Submitted', val: medDemoStats.counts.total_submitted },
              { label: 'Matched', val: medDemoStats.counts.matched },
              { label: 'Mismatched', val: medDemoStats.counts.mismatched },
              { label: 'Not Found', val: medDemoStats.counts.not_found },
              { label: 'Pending Approval', val: medDemoStats.counts.pending_officer_approval },
              { label: 'Verified', val: medDemoStats.counts.verified },
              { label: 'Rejected', val: medDemoStats.counts.rejected },
            ].map((s) => (
              <div key={s.label} className="rounded-lg bg-violet-50/70 border border-violet-100 p-2.5">
                <p className="text-[10px] text-slate-600 font-semibold">{s.label}</p>
                <p className="text-lg font-extrabold text-violet-900">{s.val ?? 0}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4 Subsections Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'applications', label: 'A. Application Reports', icon: ClipboardList },
          { key: 'allocations', label: 'B. Subsidy Allocation Reports', icon: Wallet },
          { key: 'audit', label: 'C. Audit History', icon: History },
          { key: 'export', label: 'D. Report Export (PDF / Excel CSV)', icon: Download },
        ].map((tb) => {
          const Icon = tb.icon
          return (
            <button
              key={tb.key}
              type="button"
              onClick={() => setTab(tb.key)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold border transition ${
                tab === tb.key ? 'bg-violet-600 text-white border-violet-600 shadow-sm' : 'bg-white text-slate-700 border-slate-200 hover:bg-violet-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {tb.label}
            </button>
          )
        })}
      </div>

      {/* A. APPLICATION REPORTS */}
      {tab === 'applications' && (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
          <div className="p-4 border-b border-slate-100 flex flex-wrap justify-between items-center gap-3">
            <p className="text-xs font-bold text-slate-900">Total Applications: {filteredApps.length}</p>
            <input type="text" className="input-field py-1.5 text-xs w-64" placeholder="Search ID, applicant, scheme..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="table-scroll">
            <table className="w-full text-left text-xs">
              <thead className="bg-violet-950 text-white uppercase">
                <tr>
                  <th className="px-3.5 py-2.5">App ID</th>
                  <th className="px-3.5 py-2.5">Household ID</th>
                  <th className="px-3.5 py-2.5">Applicant</th>
                  <th className="px-3.5 py-2.5">Scheme</th>
                  <th className="px-3.5 py-2.5">Mandal</th>
                  <th className="px-3.5 py-2.5">Score</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5">Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredApps.slice(0, 60).map((a) => (
                  <tr key={a.application_id}>
                    <td className="px-3.5 py-2 font-mono font-semibold">{a.application_code}</td>
                    <td className="px-3.5 py-2 font-mono text-violet-800">{a.family_code}</td>
                    <td className="px-3.5 py-2">{a.applicant_name}</td>
                    <td className="px-3.5 py-2 max-w-[160px] truncate">{a.scheme_name}</td>
                    <td className="px-3.5 py-2">{a.mandal}</td>
                    <td className="px-3.5 py-2 font-bold">{a.vulnerability_score?.toFixed(1)}</td>
                    <td className="px-3.5 py-2"><StatusBadge status={a.status} /></td>
                    <td className="px-3.5 py-2"><StatusBadge status={a.verification_result} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* B. SUBSIDY ALLOCATION REPORTS */}
      {tab === 'allocations' && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl bg-white border border-slate-200 p-3.5"><span className="text-slate-500">Recommended</span><p className="text-lg font-extrabold text-violet-700">{formatINR(subsidies?.total_recommended || 0)}</p></div>
            <div className="rounded-xl bg-white border border-slate-200 p-3.5"><span className="text-slate-500">Approved</span><p className="text-lg font-extrabold text-indigo-700">{formatINR(subsidies?.total_approved || 0)}</p></div>
            <div className="rounded-xl bg-white border border-slate-200 p-3.5"><span className="text-slate-500">Paid</span><p className="text-lg font-extrabold text-emerald-700">{formatINR(subsidies?.total_paid || 0)}</p></div>
            <div className="rounded-xl bg-white border border-slate-200 p-3.5"><span className="text-slate-500">Remaining Budget</span><p className="text-lg font-extrabold text-slate-900">{formatINR(Math.max(0, (subsidies?.total_budget || 0) - (subsidies?.total_approved || 0)))}</p></div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
            <div className="table-scroll">
              <table className="w-full text-left text-xs">
                <thead className="bg-violet-950 text-white uppercase">
                  <tr>
                    <th className="px-3.5 py-2.5">Household ID</th>
                    <th className="px-3.5 py-2.5">Applicant</th>
                    <th className="px-3.5 py-2.5">Scheme</th>
                    <th className="px-3.5 py-2.5">Score</th>
                    <th className="px-3.5 py-2.5">Recommended</th>
                    <th className="px-3.5 py-2.5">Approved</th>
                    <th className="px-3.5 py-2.5">Paid</th>
                    <th className="px-3.5 py-2.5">Payment Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(subsidies?.items || []).slice(0, 60).map((it) => (
                    <tr key={it.application_id}>
                      <td className="px-3.5 py-2 font-mono font-semibold text-violet-900">{it.family_code}</td>
                      <td className="px-3.5 py-2">{it.applicant_name}</td>
                      <td className="px-3.5 py-2 max-w-[160px] truncate">{it.scheme_name}</td>
                      <td className="px-3.5 py-2 font-bold">{it.vulnerability_score.toFixed(1)}</td>
                      <td className="px-3.5 py-2 text-violet-700">{formatINR(it.recommended_amount)}</td>
                      <td className="px-3.5 py-2 text-indigo-700 font-bold">{formatINR(it.approved_amount)}</td>
                      <td className="px-3.5 py-2 text-emerald-700 font-bold">{formatINR(it.paid_amount)}</td>
                      <td className="px-3.5 py-2"><StatusBadge status={it.payment_status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* C. AUDIT HISTORY */}
      {tab === 'audit' && (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
          <div className="table-scroll">
            <table className="w-full text-left text-xs">
              <thead className="bg-violet-950 text-white uppercase tracking-wide">
                <tr>
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Officer / Actor</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Entity</th>
                  <th className="px-4 py-2.5">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2 text-slate-500 whitespace-nowrap">{new Date(l.created_at).toLocaleString()}</td>
                    <td className="px-4 py-2 font-mono">{l.actor_identifier} ({l.actor_role})</td>
                    <td className="px-4 py-2 font-semibold text-violet-950">{l.action}</td>
                    <td className="px-4 py-2 font-mono text-slate-600">{l.entity_type}:{l.entity_id}</td>
                    <td className="px-4 py-2 text-slate-600 max-w-xs truncate">{JSON.stringify(l.details || {})}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* D. REPORT EXPORT */}
      {tab === 'export' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {REPORTS.map((rep) => (
            <div key={rep.key} className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between shadow-sm">
              <div>
                <FileText className="h-5 w-5 text-violet-600 mb-2" />
                <h2 className="text-sm font-bold text-slate-900">{rep.title}</h2>
                <p className="mt-1 text-xs text-slate-600">{rep.desc}</p>
              </div>
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  disabled={busy === `${rep.key}-csv`}
                  onClick={() => handleExport(rep.key, 'csv')}
                  className="btn-secondary flex-1 text-xs py-1.5"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" /> Excel / CSV
                </button>
                <button
                  type="button"
                  disabled={busy === `${rep.key}-pdf`}
                  onClick={() => handleExport(rep.key, 'pdf')}
                  className="rounded-lg bg-violet-600 hover:bg-violet-700 text-white font-semibold flex-1 text-xs py-1.5 inline-flex items-center justify-center gap-1.5"
                >
                  <Download className="h-3.5 w-3.5" /> PDF
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Download, FileSpreadsheet, FileText, History } from 'lucide-react'
import { api, downloadReport } from '../../services/api'
import { Alert, PageHeader } from '../../components/UI'

const REPORTS = [
  { key: 'applicants', title: 'Applicant Registration Report', desc: 'Registered citizens, families, income, size, and verification status.' },
  { key: 'vulnerability', title: 'Vulnerability Assessment Report', desc: 'NAYANA scores, categories, completeness %, and peer-group clusters.' },
  { key: 'eligibility', title: 'Scheme Eligibility Report', desc: 'Independent rule-based eligibility statuses alongside reference scores.' },
  { key: 'budgets', title: 'District & Scheme Budget Report', desc: 'Available pools, allocated amounts, remaining headroom, and grant caps.' },
  { key: 'allocations', title: 'Family-Wise Allocation Report', desc: 'Recommended, approved, and overridden subsidy allocations per run.' },
  { key: 'comparison', title: 'Classical vs Quantum Comparison', desc: 'Measured OR-Tools vs QAOA simulator metrics and pass/fail checks.' },
  { key: 'fairness', title: 'Fairness Analysis Report', desc: 'High-vulnerability share, priority ratio, Gini, and unmet demand.' },
  { key: 'appeals', title: 'Appeal Management Report', desc: 'Citizen appeals, resolution statuses, and officer decision notes.' },
]

export function ReportsPage() {
  const [logs, setLogs] = useState([])
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState('')

  useEffect(() => {
    api.get('/audit-logs?limit=25').then((r) => setLogs(r.data)).catch(() => {})
  }, [])

  const handleExport = async (key, fmt) => {
    setBusy(`${key}-${fmt}`)
    setMsg('')
    try {
      await downloadReport(key, fmt)
      setMsg(`Downloaded ${key} report as ${fmt.toUpperCase()}.`)
    } finally {
      setBusy('')
    }
  }

  return (
    <div>
      <PageHeader
        title="Administrative Reports & Audit Logs"
        subtitle="Export verified governance reports as PDF or CSV and review immutable system audit events."
      />
      {msg && <Alert type="success" className="mb-4">{msg}</Alert>}

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {REPORTS.map((rep) => (
          <div key={rep.key} className="card p-5 flex flex-col justify-between">
            <div>
              <FileText className="h-5 w-5 text-tealx-600 mb-2" />
              <h2 className="text-sm font-bold text-navy-900">{rep.title}</h2>
              <p className="mt-1 text-xs text-slate-600">{rep.desc}</p>
            </div>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                disabled={busy === `${rep.key}-csv`}
                onClick={() => handleExport(rep.key, 'csv')}
                className="btn-secondary flex-1 text-xs py-1.5"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> CSV
              </button>
              <button
                type="button"
                disabled={busy === `${rep.key}-pdf`}
                onClick={() => handleExport(rep.key, 'pdf')}
                className="btn-primary flex-1 text-xs py-1.5"
              >
                <Download className="h-3.5 w-3.5" /> PDF
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
          <History className="h-4 w-4 text-navy-800" />
          <h2 className="text-sm font-bold text-navy-900">Recent Immutable Audit Logs</h2>
        </div>
        <div className="table-scroll">
          <table className="w-full text-left text-xs">
            <thead className="bg-navy-900 text-white uppercase tracking-wide">
              <tr>
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-4 py-2.5">Actor</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">Entity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2 text-slate-500 whitespace-nowrap">{new Date(l.created_at).toLocaleString()}</td>
                  <td className="px-4 py-2 font-mono">{l.actor_identifier} ({l.actor_role})</td>
                  <td className="px-4 py-2 font-semibold text-navy-900">{l.action}</td>
                  <td className="px-4 py-2 font-mono text-slate-600">{l.entity_type}:{l.entity_id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

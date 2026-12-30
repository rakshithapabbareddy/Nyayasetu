import { useEffect, useState } from 'react'
import {
  CheckCircle2,
  XCircle,
  Clock,
  ChevronDown,
  ChevronUp,
  Eye,
  User,
  Info,
  HeartPulse,
  ShieldCheck,
  Search,
  AlertTriangle,
} from 'lucide-react'
import { api, formatINR } from '../../services/api'
import { useLanguage } from '../../context/LanguageContext'
import { Alert, LoadingState, Modal } from '../../components/UI'

const WORKFLOW_STEPS = [
  { id: 1, label: 'Fetch Record' },
  { id: 2, label: 'Verify Documents' },
  { id: 3, label: 'Validate Eligibility' },
  { id: 4, label: 'Check Medical Certificate' },
  { id: 5, label: 'Review & Approve' },
]

function StatusIcon({ status, size = 'h-6 w-6' }) {
  if (status === 'Matched') return <CheckCircle2 className={`${size} text-emerald-600 shrink-0`} />
  if (status === 'Not Matched' || status === 'Invalid / Expired') return <XCircle className={`${size} text-rose-600 shrink-0`} />
  return <Clock className={`${size} text-amber-500 shrink-0`} />
}

function StatusPill({ status }) {
  let cls = 'bg-amber-50 text-amber-800 border-amber-200'
  if (status === 'Matched') cls = 'bg-emerald-50 text-emerald-700 border-emerald-200'
  else if (status === 'Not Matched' || status === 'Invalid / Expired') cls = 'bg-rose-50 text-rose-700 border-rose-200'
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${cls}`}>
      {status === 'Matched' && '✓ '}
      {status}
    </span>
  )
}

export function DocumentVerificationPage() {
  const { t } = useLanguage()
  const [applications, setApplications] = useState([])
  const [search, setSearch] = useState('')
  const [selectedAppId, setSelectedAppId] = useState(null)
  const [report, setReport] = useState(null)
  const [auditLogs, setAuditLogs] = useState([])
  const [auditOpen, setAuditOpen] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(false)

  const [pendingDecision, setPendingDecision] = useState('approved')
  const [remarks, setRemarks] = useState('')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [loadingList, setLoadingList] = useState(true)
  const [loadingReport, setLoadingReport] = useState(false)

  const loadApplications = (q = '') => {
    setLoadingList(true)
    const qs = q.trim() ? `?search=${encodeURIComponent(q.trim())}` : ''
    api
      .get(`/verification/applications${qs}`)
      .then((res) => {
        setApplications(res.data || [])
        if (!selectedAppId && res.data?.length > 0) {
          setSelectedAppId(res.data[0].application_id)
        }
      })
      .finally(() => setLoadingList(false))
  }

  const loadAudit = (appCode) => {
    const qs = appCode ? `?application_code=${encodeURIComponent(appCode)}&limit=25` : '?limit=25'
    api.get(`/verification/audit-log${qs}`).then((r) => setAuditLogs(r.data || [])).catch(() => {})
  }

  useEffect(() => {
    loadApplications('')
  }, [])

  useEffect(() => {
    if (!selectedAppId) return
    setLoadingReport(true)
    setMsg('')
    setErr('')
    api
      .get(`/verification/application/${selectedAppId}`)
      .then((res) => {
        setReport(res.data)
        setRemarks(res.data.officer_remarks || '')
        loadAudit(res.data.application_code)
      })
      .catch((error) => {
        setErr(error.response?.data?.detail || 'Failed to load verification record.')
      })
      .finally(() => setLoadingReport(false))
  }, [selectedAppId])

  const submitDecision = async (decisionOverride) => {
    if (!report) return
    const dec = decisionOverride || pendingDecision
    const finalRemarks = remarks.trim() || `Officer decision recorded: ${dec}.`
    setSaving(true)
    setErr('')
    setMsg('')
    try {
      const res = await api.post(`/verification/application/${report.application_id}/decision`, {
        decision: dec,
        remarks: finalRemarks,
      })
      setMsg(res.data.message)
      // Reload report & audit log to reflect live updated status
      const refreshed = await api.get(`/verification/application/${report.application_id}`)
      setReport(refreshed.data)
      loadAudit(refreshed.data.application_code)
    } catch (error) {
      setErr(error.response?.data?.detail || 'Could not save verification decision.')
    } finally {
      setSaving(false)
    }
  }

  const summary = report?.summary
  const appInfo = report?.applicant
  const activeStep = report?.workflow_step || 1

  const summaryClasses =
    summary?.tone === 'success'
      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
      : summary?.tone === 'error'
        ? 'bg-rose-50 border-rose-300 text-rose-900'
        : 'bg-amber-50 border-amber-300 text-amber-900'

  const summaryBadgeClasses =
    summary?.tone === 'success'
      ? 'bg-emerald-600 text-white'
      : summary?.tone === 'error'
        ? 'bg-rose-600 text-white'
        : 'bg-amber-600 text-white'

  return (
    <div className="space-y-5">
      {/* A. Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-navy-900">{t.verify.title}</h1>
          <p className="text-sm text-slate-600 mt-0.5">{t.verify.subtitle}</p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            System Ready
          </span>
        </div>
      </div>

      {/* B. Five-Step Horizontal Progress Indicator */}
      <div className="card px-4 py-5 bg-white">
        <div className="flex items-center justify-between gap-2 overflow-x-auto">
          {WORKFLOW_STEPS.map((st, idx) => {
            const done = activeStep > st.id || summary?.strict_all_passed
            const current = !done && activeStep === st.id
            return (
              <div key={st.id} className="flex items-center flex-1 min-w-[115px]">
                <div className="flex flex-col items-center text-center flex-1">
                  <div
                    className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold shadow-sm transition ${
                      done
                        ? 'bg-emerald-600 text-white'
                        : current
                          ? 'bg-blue-600 text-white ring-4 ring-blue-100'
                          : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {done ? '✓' : st.id}
                  </div>
                  <span
                    className={`mt-1.5 text-[11px] font-semibold leading-tight ${
                      done ? 'text-emerald-700' : current ? 'text-blue-700' : 'text-slate-500'
                    }`}
                  >
                    {st.label}
                  </span>
                </div>
                {idx < WORKFLOW_STEPS.length - 1 && (
                  <div className={`h-0.5 w-8 sm:w-12 -mt-5 shrink-0 ${done ? 'bg-emerald-500' : 'bg-slate-200'}`} />
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Compact Applicant Record Selector */}
      <div className="card p-3.5 bg-white flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            className="input-field py-2 pl-9 text-xs"
            placeholder="Search applicant name, Family ID, scheme..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadApplications(search)}
          />
        </div>
        <button type="button" onClick={() => loadApplications(search)} className="btn-secondary text-xs py-2 px-3">
          Filter
        </button>
        <select
          aria-label="Select application record"
          className="input-field py-2 text-xs flex-1"
          disabled={loadingList}
          value={selectedAppId || ''}
          onChange={(e) => setSelectedAppId(Number(e.target.value))}
        >
          {applications.map((a) => (
            <option key={a.application_id} value={a.application_id}>
              {a.application_code} — {a.applicant_name} ({a.family_code} • {a.mandal}) — {a.scheme_name}
            </option>
          ))}
        </select>
      </div>

      {msg && <Alert type="success">{msg}</Alert>}
      {err && <Alert type="error">{err}</Alert>}

      {loadingReport || !report ? (
        <LoadingState message="Fetching applicant records and verifying documents..." />
      ) : (
        <>
          {/* C. Full-Width Light-Blue Applicant Details Card */}
          <div className="rounded-xl border border-blue-200 bg-gradient-to-r from-[#EEF5FC] to-[#F4F9FF] p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-blue-200/80">
              <div className="flex items-center gap-2 text-sm font-bold text-navy-900">
                <User className="h-4 w-4 text-blue-700" />
                Applicant Details
              </div>
              <span className="text-xs font-mono font-semibold text-navy-800 bg-white border border-blue-200 rounded-md px-2.5 py-1">
                Record ID: {appInfo.record_id} &bull; Family ID: {appInfo.family_code}
              </span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-xs">
              <div>
                <p className="text-slate-500 font-medium">Name</p>
                <p className="font-bold text-navy-900 text-sm mt-0.5">{appInfo.name}</p>
              </div>
              <div>
                <p className="text-slate-500 font-medium">Family Income</p>
                <p className="font-bold text-navy-900 text-sm mt-0.5">{formatINR(appInfo.family_income)} / year</p>
              </div>
              <div>
                <p className="text-slate-500 font-medium">Caste Category</p>
                <p className="font-bold text-navy-900 text-sm mt-0.5">{appInfo.caste_category}</p>
              </div>
              <div>
                <p className="text-slate-500 font-medium flex items-center gap-1">
                  <HeartPulse className="h-3.5 w-3.5 text-navy-700" /> Medical Certificate No.
                </p>
                <p className="font-bold font-mono text-navy-900 text-sm mt-0.5">{appInfo.medical_certificate_number}</p>
              </div>
              <div className="col-span-2 md:col-span-1">
                <p className="text-slate-500 font-medium">Scheme</p>
                <p className="font-bold text-navy-900 text-sm mt-0.5 leading-snug">{appInfo.scheme_name}</p>
              </div>
            </div>
          </div>

          {/* D. Individual Verification Result Cards (5 Primary Rows) */}
          <div className="space-y-3">
            {report.report_cards.map((card) => {
              const rowCls =
                card.status === 'Matched'
                  ? 'border-emerald-200 bg-emerald-50/40'
                  : card.status === 'Not Matched' || card.status === 'Invalid / Expired'
                    ? 'border-rose-200 bg-rose-50/40'
                    : 'border-amber-200 bg-amber-50/35'
              return (
                <div
                  key={card.key}
                  className={`rounded-xl border px-4 py-3.5 flex items-center justify-between gap-4 shadow-sm ${rowCls}`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <StatusIcon status={card.status} />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-navy-900">{card.title}</p>
                      <p className="text-xs text-slate-600 mt-0.5">{card.detail}</p>
                    </div>
                  </div>
                  <StatusPill status={card.status} />
                </div>
              )
            })}
          </div>

          {/* E. Overall Verification Summary Card (Dynamic — ZERO Hardcoded Values) */}
          <div className={`rounded-xl border-2 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm ${summaryClasses}`}>
            <div className="flex items-start gap-3.5">
              {summary.tone === 'success' ? (
                <CheckCircle2 className="h-9 w-9 text-emerald-600 shrink-0" />
              ) : summary.tone === 'error' ? (
                <XCircle className="h-9 w-9 text-rose-600 shrink-0" />
              ) : (
                <AlertTriangle className="h-9 w-9 text-amber-600 shrink-0" />
              )}
              <div>
                <h2 className="text-lg font-extrabold">{summary.label}</h2>
                <p className="text-xs mt-1 opacity-90">
                  Checked <strong>{summary.total_records_checked}</strong> records &bull;{' '}
                  <strong>{summary.matched_records}</strong> Matched &bull;{' '}
                  <strong>{summary.pending_records}</strong> Pending &bull;{' '}
                  <strong>{summary.failed_records}</strong> Failed
                </p>
              </div>
            </div>
            <div className={`shrink-0 rounded-full px-4 py-2 text-sm font-extrabold shadow-sm ${summaryBadgeClasses}`}>
              Match: {summary.match_percentage}%
            </div>
          </div>

          {/* F. Final Decision Card */}
          <div className="card p-5 space-y-4">
            <h2 className="text-base font-bold text-navy-900">Final Decision</h2>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div
                className={`flex-1 rounded-lg border px-4 py-3 text-xs font-medium flex items-center gap-2 ${
                  summary.strict_all_passed
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                {summary.strict_all_passed ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>All mandatory checks passed. You may confirm approval for this record.</span>
                  </>
                ) : (
                  <>
                    <Info className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>Approval is locked while any required check is pending, invalid, or mismatched. You may record Pending/Reject or review details.</span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button type="button" onClick={() => setDetailsOpen(true)} className="btn-secondary text-xs py-2.5">
                  <Eye className="h-4 w-4" /> {t.verify.viewDetails}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => submitDecision('rejected')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-4 py-2.5 text-xs font-bold shadow-sm transition disabled:opacity-50"
                >
                  <XCircle className="h-4 w-4" /> {t.verify.reject}
                </button>
                <button
                  type="button"
                  disabled={saving || !summary.can_approve}
                  onClick={() => submitDecision('approved')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 text-sm font-bold shadow-md transition disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <ShieldCheck className="h-4 w-4" /> {t.verify.approve}
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-slate-100">
              <select
                aria-label="Decision selection"
                className="input-field py-2 text-xs sm:w-48"
                value={pendingDecision}
                onChange={(e) => setPendingDecision(e.target.value)}
              >
                <option value="pending">Keep Pending</option>
                <option value="mismatch">Mark Mismatch</option>
                <option value="rejected">Reject</option>
                {summary.can_approve && <option value="approved">Approve</option>}
              </select>
              <input
                type="text"
                className="input-field py-2 text-xs flex-1"
                placeholder="Officer verification remarks (saved with decision to Audit Log)..."
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
              />
              <button type="button" disabled={saving} onClick={() => submitDecision()} className="btn-ink text-xs py-2 px-4 shrink-0">
                {saving ? 'Saving...' : t.verify.saveDecision}
              </button>
            </div>
          </div>

          {/* G. Collapsible Audit Log Section */}
          <div className="card overflow-hidden">
            <button
              type="button"
              onClick={() => setAuditOpen((v) => !v)}
              className="w-full px-5 py-3.5 flex items-center justify-between text-sm font-bold text-navy-900 bg-slate-50 hover:bg-slate-100 transition"
            >
              <span className="flex items-center gap-2">
                <Info className="h-4 w-4 text-navy-700" />
                Audit Log ({auditLogs.length})
              </span>
              {auditOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            {auditOpen && (
              <div className="table-scroll border-t border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-white border-b border-slate-200 text-slate-600 uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Timestamp</th>
                      <th className="px-4 py-2.5">Officer / Actor</th>
                      <th className="px-4 py-2.5">Activity</th>
                      <th className="px-4 py-2.5">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditLogs.length === 0 ? (
                      <tr><td colSpan={4} className="px-4 py-4 text-center text-slate-500">No audit entries for this record yet.</td></tr>
                    ) : (
                      auditLogs.map((l) => (
                        <tr key={l.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 whitespace-nowrap text-slate-500">{new Date(l.created_at).toLocaleString()}</td>
                          <td className="px-4 py-2.5 font-mono font-semibold text-navy-800">{l.actor_identifier}</td>
                          <td className="px-4 py-2.5 font-semibold text-navy-900">{l.action.replaceAll('_', ' ')}</td>
                          <td className="px-4 py-2.5 text-slate-600">
                            {l.details?.previous_status && l.details?.updated_status
                              ? `${l.details.previous_status} → ${l.details.updated_status}`
                              : l.details?.result || (l.details?.medical_cert_status ? `Medical: ${l.details.medical_cert_status}` : '—')}
                            {l.details?.remarks ? ` • ${l.details.remarks}` : ''}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Detailed 7-Check Verification Modal */}
          <Modal open={detailsOpen} onClose={() => setDetailsOpen(false)} title={`Detailed Verification Checks — ${report.application_code}`} maxWidth="max-w-3xl">
            <div className="space-y-3 text-xs">
              {report.document_checks.map((chk) => (
                <div key={chk.label} className="rounded-lg border border-slate-200 p-3.5 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <StatusIcon status={chk.status} size="h-5 w-5" />
                    <div>
                      <p className="font-bold text-navy-900">{chk.label}</p>
                      <p className="text-slate-600 mt-0.5">{chk.detail}</p>
                    </div>
                  </div>
                  <StatusPill status={chk.status} />
                </div>
              ))}

              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                <p className="font-bold text-navy-900">Medical Certificate Validation Details</p>
                <p><strong>Certificate No.:</strong> <span className="font-mono">{report.medical_certificate.certificate_number}</span></p>
                <p><strong>Medical Category:</strong> {report.medical_certificate.medical_category}</p>
                <p><strong>Hospital:</strong> {report.medical_certificate.hospital_name}</p>
                <p><strong>Validity Status:</strong> {report.medical_certificate.validity_status}</p>
                {report.medical_certificate.mismatch_reason && (
                  <p className="text-rose-700 font-semibold"><strong>Mismatch Reason:</strong> {report.medical_certificate.mismatch_reason}</p>
                )}
              </div>
            </div>
          </Modal>
        </>
      )}
    </div>
  )
}

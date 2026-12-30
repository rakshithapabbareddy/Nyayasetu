import { useEffect, useState } from 'react'
import { Scale, CheckCircle2, Clock, AlertTriangle, FileText } from 'lucide-react'
import { api, formatINR } from '../../services/api'
import { Alert, EmptyState, LoadingState, Modal, PageHeader, StatusBadge } from '../../components/UI'

function ProgressTracker({ app }) {
  const steps = [
    { label: 'Application Submitted', done: true },
    { label: 'Details Confirmed', done: !!app.citizen_confirmed },
    { label: 'AI Assessment Completed', done: app.vulnerability_score !== null && app.vulnerability_score !== undefined },
    { label: 'Officer Review Pending', done: app.verification_stage === 'pending_verification' || app.verification_stage === 'result' },
    { label: `Govt. Verification (${(app.verification_result || 'pending').toUpperCase()})`, done: app.verification_result === 'verified', warn: app.verification_result === 'mismatch' },
    { label: 'Final Decision', done: app.approved_amount !== null && app.approved_amount !== undefined },
  ]
  return (
    <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
      {steps.map((st, idx) => (
        <div
          key={idx}
          className={`rounded-xl border px-2.5 py-2 text-[11px] flex items-center gap-1.5 ${
            st.warn
              ? 'bg-rose-50 border-rose-300 text-rose-800 font-semibold'
              : st.done
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 font-semibold'
                : 'bg-brand-cream border-amber-200 text-brand-muted'
          }`}
        >
          {st.warn ? (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
          ) : st.done ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
          ) : (
            <Clock className="h-3.5 w-3.5 shrink-0 text-amber-500" />
          )}
          <span className="leading-tight">{st.label}</span>
        </div>
      ))}
    </div>
  )
}

export function MyApplications() {
  const [applications, setApplications] = useState([])
  const [appeals, setAppeals] = useState([])
  const [loading, setLoading] = useState(true)
  const [appealTarget, setAppealTarget] = useState(null)
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const loadData = () => {
    Promise.all([api.get('/applications/me'), api.get('/appeals/me')])
      .then(([a, ap]) => {
        setApplications(a.data)
        setAppeals(ap.data)
      })
      .finally(() => setLoading(false))
  }

  useEffect(() => { loadData() }, [])

  const submitAppeal = async (e) => {
    e.preventDefault()
    setErr('')
    try {
      await api.post('/appeals', { application_id: appealTarget.id, reason, supporting_details: details })
      setMsg(`Appeal submitted for ${appealTarget.application_code}.`)
      setAppealTarget(null)
      setReason('')
      setDetails('')
      loadData()
    } catch (error) {
      setErr(error.response?.data?.detail || 'Could not submit appeal.')
    }
  }

  if (loading) return <LoadingState message="Loading application tracking..." />

  return (
    <div>
      <PageHeader
        title="Track Applications & Appeals"
        subtitle="AI assessment and government officer verification are tracked strictly as separate stages."
      />

      {msg && <Alert type="success" className="mb-5">{msg}</Alert>}

      {applications.length === 0 ? (
        <EmptyState icon={FileText} title="No applications submitted yet" description="Apply for a suitable scheme after confirming your family profile." />
      ) : (
        <div className="space-y-4 mb-8">
          {applications.map((app) => (
            <div key={app.id} className="card p-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-mono text-amber-700 font-semibold">{app.application_code} &bull; {app.family_code} &bull; {app.mandal}, West Godavari</p>
                  <h2 className="text-lg font-bold text-brand-ink">{app.scheme_name}</h2>
                  <div className="mt-1.5 flex flex-wrap gap-2 items-center">
                    <StatusBadge status={app.verification_result} />
                    {app.ai_priority && <StatusBadge status={app.ai_priority} />}
                    <span className="text-xs text-brand-muted">Stage: <strong className="capitalize text-brand-ink">{(app.verification_stage || 'pending').replaceAll('_', ' ')}</strong></span>
                    {app.approved_amount !== null && app.approved_amount !== undefined && (
                      <span className="text-xs font-bold text-emerald-700">• Approved by Officer: {formatINR(app.approved_amount)}</span>
                    )}
                  </div>
                </div>
                <button type="button" onClick={() => { setAppealTarget(app); setErr('') }} className="btn-secondary text-xs py-2 shrink-0">
                  <Scale className="h-3.5 w-3.5" /> Submit Appeal / Query
                </button>
              </div>

              <ProgressTracker app={app} />

              {app.missing_documents?.length > 0 && (
                <Alert type="warning" className="mt-3 text-xs">
                  <strong>Missing Documents:</strong> {app.missing_documents.join(', ')} — upload them in Family Registration.
                </Alert>
              )}

              {app.mismatch_reasons?.length > 0 && (
                <Alert type="error" className="mt-3 text-xs">
                  <strong>Document Mismatch Reason(s):</strong> {app.mismatch_reasons.join('; ')}
                </Alert>
              )}

              {app.officer_remarks && (
                <Alert type="info" className="mt-3 text-xs">
                  <strong>Officer Verification Remarks:</strong> {app.officer_remarks}
                </Alert>
              )}

              {app.status_history?.length > 0 && (
                <div className="mt-3 pt-3 border-t border-amber-100 flex flex-wrap gap-2">
                  {app.status_history.map((h, i) => (
                    <span key={i} className="inline-flex items-center gap-1 rounded-lg bg-brand-cream border border-amber-200 px-2.5 py-1 text-[11px] text-brand-ink">
                      <strong>{h.status}</strong> <span className="text-brand-muted">{new Date(h.at).toLocaleDateString()}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-amber-200 bg-brand-peach/60">
          <h2 className="text-sm font-bold text-brand-ink">Your Appeals ({appeals.length})</h2>
        </div>
        {appeals.length === 0 ? (
          <p className="p-5 text-xs text-brand-muted">No appeals submitted.</p>
        ) : (
          <div className="table-scroll">
            <table className="w-full text-left text-xs">
              <thead className="bg-brand-cream border-b border-amber-200 text-brand-ink uppercase">
                <tr><th className="px-4 py-3">Appeal ID</th><th className="px-4 py-3">Application</th><th className="px-4 py-3">Reason</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Officer Notes</th></tr>
              </thead>
              <tbody className="divide-y divide-amber-100">
                {appeals.map((ap) => (
                  <tr key={ap.id}>
                    <td className="px-4 py-3 font-mono font-semibold">{ap.appeal_code}</td>
                    <td className="px-4 py-3">{ap.application_code} ({ap.scheme_name})</td>
                    <td className="px-4 py-3">{ap.reason}</td>
                    <td className="px-4 py-3"><StatusBadge status={ap.status} /></td>
                    <td className="px-4 py-3 text-brand-muted">{ap.officer_notes || 'Pending review'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={!!appealTarget} onClose={() => setAppealTarget(null)} title={`Submit Appeal — ${appealTarget?.application_code}`} maxWidth="max-w-lg">
        <form onSubmit={submitAppeal} className="space-y-4 text-xs">
          {err && <Alert type="error">{err}</Alert>}
          <div><label className="label-text" htmlFor="ap-r">Reason</label><input id="ap-r" required minLength={4} className="input-field" value={reason} onChange={(e) => setReason(e.target.value)} /></div>
          <div><label className="label-text" htmlFor="ap-d">Supporting Details</label><textarea id="ap-d" rows={4} required minLength={10} className="input-field" value={details} onChange={(e) => setDetails(e.target.value)} /></div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAppealTarget(null)} className="btn-secondary text-xs">Cancel</button>
            <button type="submit" className="btn-primary text-xs">Submit Appeal</button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

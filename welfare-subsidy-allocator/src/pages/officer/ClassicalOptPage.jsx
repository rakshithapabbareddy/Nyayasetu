import { useEffect, useState } from 'react'
import { Cpu, Play, CheckCircle2 } from 'lucide-react'
import { api, formatINR } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { Alert, Modal, PageHeader, StatCard, StatusBadge, VulnerabilityBar } from '../../components/UI'

export function ClassicalOptPage() {
  const { user } = useAuth()
  const [schemes, setSchemes] = useState([])
  const [district, setDistrict] = useState('West Godavari')
  const [schemeId, setSchemeId] = useState('')
  const [budgetLimit, setBudgetLimit] = useState('150000')
  const [equityAlpha, setEquityAlpha] = useState('1.5')
  const [run, setRun] = useState(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')

  const [reviewItem, setReviewItem] = useState(null)
  const [reviewAction, setReviewAction] = useState('approved')
  const [reviewAmount, setReviewAmount] = useState('')
  const [reviewReason, setReviewReason] = useState('')

  useEffect(() => {
    api.get('/schemes').then((r) => setSchemes(r.data))
    api.get('/optimization/runs?method=ortools').then((r) => {
      if (r.data.length > 0) {
        api.get(`/optimization/runs/${r.data[0].id}`).then((d) => setRun(d.data))
      }
    })
  }, [])

  const executeSolver = async (endpoint) => {
    setRunning(true)
    setError('')
    setMsg('')
    try {
      const payload = {
        district,
        scheme_id: schemeId ? Number(schemeId) : null,
        budget_limit: Number(budgetLimit),
        equity_alpha: Number(equityAlpha),
      }
      const res = await api.post(`/optimization/${endpoint}`, payload)
      setRun(res.data)
      setMsg(`${endpoint === 'ortools' ? 'Google OR-Tools MILP' : 'Baseline Equal-Share'} completed in ${res.data.execution_time_ms.toFixed(2)} ms.`)
    } catch (err) {
      setError(err.response?.data?.detail || 'Optimization failed.')
    } finally {
      setRunning(false)
    }
  }

  const submitReview = async (e) => {
    e.preventDefault()
    await api.post(`/optimization/allocations/${reviewItem.id}/review`, {
      action: reviewAction,
      final_approved_amount: reviewAction === 'modified' ? Number(reviewAmount) : undefined,
      override_reason: reviewReason,
    })
    setReviewItem(null)
    setReviewReason('')
    const refreshed = await api.get(`/optimization/runs/${run.id}`)
    setRun(refreshed.data)
    setMsg('Human review decision recorded in immutable audit log.')
  }

  return (
    <div>
      <PageHeader
        title="Classical Optimization — Google OR-Tools"
        subtitle="Equity-adjusted Mixed-Integer Linear Programming (CBC solver) enforcing hard budget, eligibility, and grant bounds."
      />

      {error && <Alert type="error" className="mb-4">{error}</Alert>}
      {msg && <Alert type="success" className="mb-4">{msg}</Alert>}

      <div className="card p-5 mb-6 grid sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
        <div>
          <label className="label-text" htmlFor="c-dist">District</label>
          <select id="c-dist" className="input-field" value={district} onChange={(e) => setDistrict(e.target.value)}>
            <option value="West Godavari">West Godavari</option>
          </select>
        </div>
        <div>
          <label className="label-text" htmlFor="c-scheme">Scheme (optional)</label>
          <select id="c-scheme" className="input-field" value={schemeId} onChange={(e) => setSchemeId(e.target.value)}>
            <option value="">All District Schemes</option>
            {schemes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label-text" htmlFor="c-bud">Budget Limit (INR)</label>
          <input id="c-bud" type="number" min="10000" className="input-field" value={budgetLimit} onChange={(e) => setBudgetLimit(e.target.value)} />
        </div>
        <div>
          <label className="label-text" htmlFor="c-alpha">Equity Exponent (α)</label>
          <input id="c-alpha" type="number" step="0.1" min="0.5" max="4" className="input-field" value={equityAlpha} onChange={(e) => setEquityAlpha(e.target.value)} />
        </div>
        <div className="flex gap-2">
          <button type="button" disabled={running} onClick={() => executeSolver('classical')} className="btn-primary flex-1 text-xs">
            <Play className="h-3.5 w-3.5" /> OR-Tools
          </button>
          <button type="button" disabled={running} onClick={() => executeSolver('baseline')} className="btn-secondary text-xs">
            Baseline
          </button>
        </div>
      </div>

      {run && (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
            <StatCard label="Total Allocated" value={formatINR(run.total_allocated)} sub={`${run.budget_utilization_pct}% of ${formatINR(run.budget_limit)}`} icon={Cpu} accent="navy" />
            <StatCard label="Objective Value" value={run.objective_value.toLocaleString('en-IN')} sub={`Method: ${run.method.toUpperCase()}`} icon={CheckCircle2} accent="teal" />
            <StatCard label="Execution Time" value={`${run.execution_time_ms.toFixed(2)} ms`} sub={`Constraints: ${run.constraints_valid ? 'PASS' : 'FAIL'}`} icon={Cpu} accent="emerald" />
            <StatCard label="High-Vuln Share" value={`${run.high_vulnerability_share_pct}%`} sub={`${run.beneficiaries_count} beneficiaries funded`} icon={CheckCircle2} accent="amber" />
          </div>

          <div className="card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h2 className="text-sm font-bold text-navy-900">Recommended Allocations — {run.run_code}</h2>
              <StatusBadge status={run.constraints_valid ? 'PASS' : 'FAIL'} />
            </div>
            <div className="table-scroll">
              <table className="w-full text-left text-xs">
                <thead className="bg-navy-900 text-white uppercase tracking-wide">
                  <tr>
                    <th className="px-3.5 py-3">Family ID</th>
                    <th className="px-3.5 py-3">Applicant</th>
                    <th className="px-3.5 py-3">Scheme</th>
                    <th className="px-3.5 py-3">NAYANA</th>
                    <th className="px-3.5 py-3">Eligibility</th>
                    <th className="px-3.5 py-3">Requested</th>
                    <th className="px-3.5 py-3">Recommended</th>
                    <th className="px-3.5 py-3">Review</th>
                    <th className="px-3.5 py-3 text-right">Human Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {run.allocations?.slice(0, 40).map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="px-3.5 py-2.5 font-mono font-semibold">{a.family_code}</td>
                      <td className="px-3.5 py-2.5">{a.applicant_name}</td>
                      <td className="px-3.5 py-2.5 max-w-[150px] truncate">{a.scheme_name}</td>
                      <td className="px-3.5 py-2.5"><VulnerabilityBar score={a.vulnerability_score} /></td>
                      <td className="px-3.5 py-2.5"><StatusBadge status={a.eligibility_status} /></td>
                      <td className="px-3.5 py-2.5">{formatINR(a.requested_amount)}</td>
                      <td className="px-3.5 py-2.5 font-bold text-tealx-700">{formatINR(a.recommended_amount)}</td>
                      <td className="px-3.5 py-2.5"><StatusBadge status={a.review_status} /></td>
                      <td className="px-3.5 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setReviewItem(a)
                            setReviewAction('approved')
                            setReviewAmount(String(a.recommended_amount))
                            setReviewReason('')
                          }}
                          className="btn-secondary text-[11px] py-1 px-2.5"
                        >
                          Review
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <Modal open={!!reviewItem} onClose={() => setReviewItem(null)} title={`Human Review — ${reviewItem?.family_code}`} maxWidth="max-w-md">
        {reviewItem && (
          <form onSubmit={submitReview} className="space-y-4 text-xs">
            <p className="text-slate-600">
              Recommended by solver: <strong>{formatINR(reviewItem.recommended_amount)}</strong> (NAYANA {reviewItem.vulnerability_score}/100). Final authority rests with authorized officers.
            </p>
            <div>
              <label className="label-text" htmlFor="rv-act">Decision</label>
              <select id="rv-act" className="input-field" value={reviewAction} onChange={(e) => setReviewAction(e.target.value)}>
                <option value="approved">Approve Recommended Amount</option>
                <option value="modified">Modify Amount (with justification)</option>
                <option value="rejected">Reject Recommendation</option>
              </select>
            </div>
            {reviewAction === 'modified' && (
              <div>
                <label className="label-text" htmlFor="rv-amt">Final Approved Amount (INR)</label>
                <input id="rv-amt" type="number" min="0" required className="input-field" value={reviewAmount} onChange={(e) => setReviewAmount(e.target.value)} />
              </div>
            )}
            <div>
              <label className="label-text" htmlFor="rv-reason">Mandatory Audit Reason</label>
              <textarea id="rv-reason" rows={3} required minLength={4} className="input-field" value={reviewReason} onChange={(e) => setReviewReason(e.target.value)} placeholder="Record official justification..." />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReviewItem(null)} className="btn-secondary">Cancel</button>
              <button type="submit" className="btn-teal">Record Decision</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}

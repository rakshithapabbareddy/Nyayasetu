import { useEffect, useState } from 'react'
import { BadgeIndianRupee, CheckCircle2, Wallet, Clock, ShieldCheck } from 'lucide-react'
import { api, formatINR } from '../../services/api'
import { Alert, LoadingState, Modal, PageHeader, StatusBadge, VulnerabilityBar } from '../../components/UI'

const PAYMENT_STATUSES = [
  'ALL',
  'Pending Approval',
  'Approved',
  'Allocation Confirmed',
  'Payment Processing',
  'Paid',
  'Failed',
  'On Hold',
]

export function ApprovedSubsidiesPage() {
  const [data, setData] = useState(null)
  const [filter, setFilter] = useState('ALL')
  const [loading, setLoading] = useState(true)
  const [target, setTarget] = useState(null)
  const [action, setAction] = useState('approve')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const load = (st = filter) => {
    setLoading(true)
    const qs = st !== 'ALL' ? `?status_filter=${encodeURIComponent(st)}` : ''
    api
      .get(`/subsidies/tracking${qs}`)
      .then((r) => setData(r.data))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load(filter)
  }, [filter])

  const openModal = (item, defaultAction = 'approve') => {
    setTarget(item)
    setAction(defaultAction)
    setAmount(String(item.approved_amount > 0 ? item.approved_amount : (item.recommended_amount > 0 ? item.recommended_amount : item.min_grant || 5000)))
    setReason('')
    setErr('')
  }

  const submitAction = async (e) => {
    e.preventDefault()
    if (!target) return
    setSaving(true)
    setErr('')
    setMsg('')
    try {
      const payload = {
        action,
        amount: ['approve', 'modify'].includes(action) ? Number(amount) : undefined,
        reason: reason.trim() || `Officer updated subsidy status (${action}).`,
      }
      const res = await api.put(`/subsidies/${target.application_id}/action`, payload)
      setMsg(`Updated ${res.data.application_code}: ${res.data.status} (${formatINR(res.data.approved_amount)}).`)
      setTarget(null)
      load(filter)
    } catch (error) {
      setErr(error.response?.data?.detail || 'Could not update subsidy status.')
    } finally {
      setSaving(false)
    }
  }

  const remaining = Math.max(0, Number(data?.total_budget || 0) - Number(data?.total_approved || 0))

  return (
    <div className="space-y-5">
      <PageHeader
        title="Approved Subsidies & Payment Tracking"
        subtitle="Manage recommended, officer-approved, allocated, and paid subsidy amounts with budget protection."
      />

      <Alert type="info" className="text-xs">
        <strong>Demonstration Payment Workflow:</strong> Recommendations are <em>not</em> actual payments. Only authorized officers can approve final amounts. Payment statuses below reflect a clearly labelled demonstration workflow (no live bank disbursement API connected).
      </Alert>

      {msg && <Alert type="success">{msg}</Alert>}
      {err && <Alert type="error">{err}</Alert>}

      {/* Summary Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total District Budget', val: formatINR(data?.total_budget || 0), icon: Wallet, cls: 'bg-slate-900 text-white' },
          { label: 'Recommended (Unapproved)', val: formatINR(data?.total_recommended || 0), icon: Clock, cls: 'bg-violet-600 text-white' },
          { label: 'Officer-Approved Amount', val: formatINR(data?.total_approved || 0), icon: ShieldCheck, cls: 'bg-indigo-600 text-white' },
          { label: 'Actual Paid / Remaining', val: `${formatINR(data?.total_paid || 0)}`, sub: `Remaining: ${formatINR(remaining)}`, icon: BadgeIndianRupee, cls: 'bg-emerald-600 text-white' },
        ].map((c) => {
          const Icon = c.icon
          return (
            <div key={c.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase text-slate-500">{c.label}</p>
                <p className="text-xl font-extrabold text-slate-900 mt-1">{c.val}</p>
                {c.sub && <p className="text-[11px] text-emerald-700 font-semibold mt-0.5">{c.sub}</p>}
              </div>
              <div className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${c.cls}`}>
                <Icon className="h-4 w-4" />
              </div>
            </div>
          )
        })}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-2">
        {PAYMENT_STATUSES.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilter(st)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold border transition ${
              filter === st ? 'bg-violet-600 text-white border-violet-600 shadow-sm' : 'bg-white text-slate-700 border-slate-200 hover:bg-violet-50'
            }`}
          >
            {st === 'ALL' ? 'All Records' : st}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
        {loading ? (
          <LoadingState message="Loading subsidy & payment tracking..." />
        ) : (
          <div className="table-scroll">
            <table className="w-full text-left text-xs">
              <thead className="bg-violet-950 text-white uppercase tracking-wide">
                <tr>
                  <th className="px-3.5 py-3">Household ID</th>
                  <th className="px-3.5 py-3">Applicant</th>
                  <th className="px-3.5 py-3">Scheme</th>
                  <th className="px-3.5 py-3">Score / Priority</th>
                  <th className="px-3.5 py-3">Recommended</th>
                  <th className="px-3.5 py-3">Approved</th>
                  <th className="px-3.5 py-3">Paid</th>
                  <th className="px-3.5 py-3">Payment Status</th>
                  <th className="px-3.5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.items || []).slice(0, 60).map((it) => (
                  <tr key={it.application_id} className="hover:bg-violet-50/40">
                    <td className="px-3.5 py-2.5 font-mono font-semibold text-violet-900 whitespace-nowrap">{it.family_code}</td>
                    <td className="px-3.5 py-2.5 font-medium">{it.applicant_name}</td>
                    <td className="px-3.5 py-2.5 max-w-[160px] truncate">{it.scheme_name}</td>
                    <td className="px-3.5 py-2.5">
                      <VulnerabilityBar score={it.vulnerability_score} />
                      <span className="text-[10px] text-slate-500">{it.priority_tier}</span>
                    </td>
                    <td className="px-3.5 py-2.5 text-violet-700 font-semibold">{formatINR(it.recommended_amount)}</td>
                    <td className="px-3.5 py-2.5 font-bold text-indigo-700">{it.approved_amount > 0 ? formatINR(it.approved_amount) : '—'}</td>
                    <td className="px-3.5 py-2.5 font-bold text-emerald-700">{it.paid_amount > 0 ? formatINR(it.paid_amount) : '—'}</td>
                    <td className="px-3.5 py-2.5"><StatusBadge status={it.payment_status} /></td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={() => openModal(it, it.approved_amount > 0 ? 'Allocation Confirmed' : 'approve')}
                        className="rounded-lg bg-violet-600 hover:bg-violet-700 text-white px-2.5 py-1 text-[11px] font-semibold"
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={!!target} onClose={() => setTarget(null)} title={`Subsidy & Payment Action — ${target?.family_code || ''}`} maxWidth="max-w-lg">
        {target && (
          <form onSubmit={submitAction} className="space-y-4 text-xs">
            {err && <Alert type="error">{err}</Alert>}
            <div className="rounded-xl bg-violet-50 border border-violet-200 p-3.5 space-y-1">
              <p><strong>Applicant:</strong> {target.applicant_name} ({target.application_code})</p>
              <p><strong>Scheme:</strong> {target.scheme_name} (Grant band: {formatINR(target.min_grant)} – {formatINR(target.max_grant)})</p>
              <p><strong>Recommended:</strong> {formatINR(target.recommended_amount)} &bull; <strong>Currently Approved:</strong> {formatINR(target.approved_amount)}</p>
            </div>

            <div>
              <label className="label-text" htmlFor="sub-act">Select Officer Action</label>
              <select id="sub-act" className="input-field py-2 text-xs" value={action} onChange={(e) => setAction(e.target.value)}>
                <option value="approve">Accept &amp; Approve Amount</option>
                <option value="modify">Modify Amount with Reason</option>
                <option value="reject">Reject Allocation with Reason</option>
                <option value="Allocation Confirmed">Mark: Allocation Confirmed (Demo)</option>
                <option value="Payment Processing">Mark: Payment Processing (Demo)</option>
                <option value="Paid">Mark: Paid (Demo)</option>
                <option value="On Hold">Mark: On Hold</option>
                <option value="Failed">Mark: Failed</option>
              </select>
            </div>

            {['approve', 'modify'].includes(action) && (
              <div>
                <label className="label-text" htmlFor="sub-amt">Final Approved Amount (INR)</label>
                <input id="sub-amt" type="number" min="1" required className="input-field py-2 font-mono font-bold" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </div>
            )}

            <div>
              <label className="label-text" htmlFor="sub-rsn">Reason / Remarks {['modify', 'reject'].includes(action) ? '*' : '(optional)'}</label>
              <textarea id="sub-rsn" rows={3} required={['modify', 'reject'].includes(action)} className="input-field" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Record official justification..." />
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setTarget(null)} className="btn-secondary text-xs">Cancel</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-violet-600 hover:bg-violet-700 text-white px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Action'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}

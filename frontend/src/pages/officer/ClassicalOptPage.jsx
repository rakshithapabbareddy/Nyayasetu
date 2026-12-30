import { useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  Wallet,
  Users,
  FileCheck2,
  ShieldCheck,
  Play,
  HelpCircle,
  Info,
  XCircle,
  ChevronDown,
  ChevronUp,
  Layers,
} from 'lucide-react'
import { api, formatINR } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { Alert, Modal, VulnerabilityBar } from '../../components/UI'

const HOW_IT_WORKS_STEPS = [
  'Citizens submit applications.',
  'Government documents are verified.',
  'NAYANA calculates vulnerability scores.',
  'OR-Tools recommends subsidy allocations.',
  'The system checks budget and eligibility constraints.',
  'Government officers review the recommendations.',
  'Authorized officers approve or reject them.',
  'Approved allocations are forwarded for the appropriate disbursement process.',
]

function SimpleMetricCard({ label, value, desc, icon: Icon, tone = 'navy' }) {
  const tones = {
    navy: 'bg-navy-900 text-white',
    emerald: 'bg-emerald-600 text-white',
    amber: 'bg-amber-500 text-white',
    rose: 'bg-rose-600 text-white',
    violet: 'bg-violet-600 text-white',
    blue: 'bg-blue-600 text-white',
  }
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col justify-between">
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</p>
          <p className="mt-1 text-xl font-extrabold text-navy-900 truncate">{value}</p>
        </div>
        <div className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${tones[tone] || tones.navy}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <p className="mt-2 text-[11px] text-slate-500 leading-snug">{desc}</p>
    </div>
  )
}

function classifyAllocationRow(a, remainingBudget) {
  const elig = (a.eligibility_status || '').toLowerCase()
  const ver = (a.verification_result || '').toLowerCase()
  const rec = Number(a.recommended_amount || 0)
  const rev = (a.review_status || 'proposed').toLowerCase()
  const appApproved = Number(a.final_approved_amount || 0)

  const isDocPending = ver === 'pending' || elig === 'pending_verification'
  const isIneligible = elig === 'ineligible'

  if (rev === 'approved' || rev === 'modified' || (appApproved > 0 && (a.application_status || '').toLowerCase() === 'approved')) {
    return {
      docStatus: 'Verified',
      selectionLabel: rev === 'modified' ? 'Approved (Modified)' : 'Approved',
      selectionTone: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      reviewLabel: 'Approved',
      reason: a.override_reason || 'Officer reviewed and approved this allocation.',
      canApprove: false,
    }
  }
  if (rev === 'rejected' || (a.application_status || '').toLowerCase().includes('rejected')) {
    return {
      docStatus: isDocPending ? 'Pending Verification' : 'Verified',
      selectionLabel: 'Rejected',
      selectionTone: 'bg-rose-50 text-rose-700 border-rose-200',
      reviewLabel: 'Rejected',
      reason: a.override_reason || 'Recommendation rejected by government officer.',
      canApprove: false,
    }
  }
  if (isDocPending) {
    return {
      docStatus: 'Pending Verification',
      selectionLabel: 'Pending verification',
      selectionTone: 'bg-amber-50 text-amber-800 border-amber-200',
      reviewLabel: 'Awaiting Verification',
      reason: 'Supporting documents are awaiting official government verification (not ineligible).',
      canApprove: false,
    }
  }
  if (isIneligible) {
    return {
      docStatus: 'Checked',
      selectionLabel: 'Ineligible',
      selectionTone: 'bg-rose-50 text-rose-700 border-rose-200',
      reviewLabel: 'Ineligible',
      reason: 'Does not meet mandatory scheme eligibility requirements.',
      canApprove: false,
    }
  }
  if (rec > 0) {
    return {
      docStatus: 'Verified',
      selectionLabel: 'Recommended',
      selectionTone: 'bg-violet-50 text-violet-800 border-violet-200',
      reviewLabel: 'Awaiting Officer Approval',
      reason: `Selected based on NAYANA vulnerability score (${Number(a.vulnerability_score).toFixed(1)}/100) within available budget.`,
      canApprove: true,
    }
  }
  return {
    docStatus: 'Verified',
    selectionLabel: 'Not selected due to budget',
    selectionTone: 'bg-slate-100 text-slate-700 border-slate-200',
    reviewLabel: 'Awaiting Officer Approval',
    reason:
      remainingBudget < Number(a.requested_amount || 0)
        ? 'Eligible, but remaining budget was prioritized for higher-vulnerability households.'
        : 'Eligible, not prioritized in this budget-constrained optimization run.',
    canApprove: false,
  }
}

export function ClassicalOptPage() {
  const { user } = useAuth()
  const [schemes, setSchemes] = useState([])
  const [district] = useState('West Godavari')
  const [schemeId, setSchemeId] = useState('')
  const [shared, setShared] = useState(null)
  const [budgetLimit, setBudgetLimit] = useState('')
  const [equityAlpha, setEquityAlpha] = useState('1.5')

  const [run, setRun] = useState(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')
  const [showHowItWorks, setShowHowItWorks] = useState(false)
  const [statusFilter, setStatusFilter] = useState('ALL')

  // Redesigned Human Review Popup state
  const [reviewItem, setReviewItem] = useState(null)
  const [reviewAction, setReviewAction] = useState('approved')
  const [reviewAmount, setReviewAmount] = useState('')
  const [reviewReason, setReviewReason] = useState('')
  const [reviewErr, setReviewErr] = useState('')
  const [reviewSaving, setReviewSaving] = useState(false)
  const [decisionSummary, setDecisionSummary] = useState(null)

  const loadSharedAndLatestRun = async (sid = schemeId) => {
    const qs = new URLSearchParams({ district })
    if (sid) qs.set('scheme_id', sid)
    try {
      const shRes = await api.get(`/optimization/shared-inputs?${qs.toString()}`)
      const sh = shRes.data
      setShared(sh)
      setBudgetLimit(String(sh.scheme_available_budget ?? sh.district_remaining_budget))

      const latestId = sh.latest_ortools_run?.id
      if (latestId) {
        const runRes = await api.get(`/optimization/runs/${latestId}`)
        setRun(runRes.data)
      } else {
        setRun(null)
      }
    } catch {
      // keep existing state cleanly
    }
  }

  useEffect(() => {
    api.get('/schemes').then((r) => setSchemes(r.data || [])).catch(() => {})
  }, [])

  useEffect(() => {
    loadSharedAndLatestRun(schemeId)
  }, [schemeId])

  const executeSolver = async () => {
    setRunning(true)
    setError('')
    setMsg('')
    try {
      const res = await api.post('/optimization/classical', {
        district,
        scheme_id: schemeId ? Number(schemeId) : null,
        budget_limit: budgetLimit ? Number(budgetLimit) : undefined,
        equity_alpha: Number(equityAlpha),
      })
      setRun(res.data)
      // Refresh single-source budgets & counts immediately (recommendations do NOT reduce remaining budget!)
      const qs = new URLSearchParams({ district })
      if (schemeId) qs.set('scheme_id', schemeId)
      const shRes = await api.get(`/optimization/shared-inputs?${qs.toString()}`)
      setShared(shRes.data)
      setMsg(
        `OR-Tools completed! Considered ${res.data.allocations?.length || 0} applications and recommended subsidies for ${res.data.beneficiaries_count} eligible household(s). Remaining budgets are unchanged until officer approval.`
      )
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not run OR-Tools allocation. Please try again.')
    } finally {
      setRunning(false)
    }
  }

  // SINGLE SOURCE OF TRUTH live budget numbers directly from backend sync_budget_totals()
  const distTotal = Number(shared?.district_total_budget ?? 4800000)
  const distCommitted = Number(shared?.district_committed_budget ?? 0)
  const distRemaining = Number(shared?.district_remaining_budget ?? Math.max(0, distTotal - distCommitted))
  const distUtilPct = Number(shared?.district_utilization_pct ?? (distTotal > 0 ? (distCommitted / distTotal) * 100 : 0))

  const schemeTotal = Number(shared?.scheme_total_budget ?? distTotal)
  const schemeCommitted = Number(shared?.scheme_committed_budget ?? distCommitted)
  const schemeAvailable = Number(shared?.scheme_available_budget ?? Math.max(0, schemeTotal - schemeCommitted))
  const schemeUtilPct = Number(shared?.scheme_utilization_pct ?? (schemeTotal > 0 ? (schemeCommitted / schemeTotal) * 100 : 0))

  const dCounts = shared?.district_counts || {}
  const sCounts = shared?.scheme_counts || {}

  const allocations = run?.allocations || []
  const recommendedTotal = Number(run?.total_allocated ?? 0)
  const recommendedCount = allocations.filter((a) => Number(a.recommended_amount) > 0).length

  const filteredAllocations = useMemo(() => {
    return allocations.filter((a) => {
      if (statusFilter === 'ALL') return true
      const info = classifyAllocationRow(a, schemeAvailable)
      return info.selectionLabel.toLowerCase().includes(statusFilter.toLowerCase())
    })
  }, [allocations, statusFilter, schemeAvailable])

  const openReviewModal = (item) => {
    const info = classifyAllocationRow(item, schemeAvailable)
    setReviewItem({ ...item, _meta: info })
    setReviewErr('')
    if (info.canApprove && Number(item.recommended_amount) > 0) {
      setReviewAction('approved')
      setReviewAmount(String(item.recommended_amount))
    } else {
      setReviewAction('rejected')
      setReviewAmount(String(item.recommended_amount || 0))
    }
    setReviewReason('')
  }

  const submitReview = async (e) => {
    e.preventDefault()
    if (!reviewItem) return
    setReviewErr('')
    const recAmt = Number(reviewItem.recommended_amount || 0)
    const isPending = reviewItem.verification_result === 'pending' || reviewItem.eligibility_status === 'pending_verification'
    const isIneligible = reviewItem.eligibility_status === 'ineligible'

    if (reviewAction === 'approved') {
      if (recAmt <= 0) {
        setReviewErr('Cannot approve ₹0 as a meaningful subsidy allocation.')
        return
      }
      if (isPending) {
        setReviewErr('Documents are still pending verification. Complete verification before approving.')
        return
      }
      if (isIneligible) {
        setReviewErr('Applicant is ineligible for this scheme and cannot be approved.')
        return
      }
    }

    if (reviewAction === 'modified') {
      const modAmt = Number(reviewAmount)
      if (isNaN(modAmt) || modAmt <= 0) {
        setReviewErr('Modified subsidy amount must be greater than ₹0.')
        return
      }
      if (reviewReason.trim().length < 4) {
        setReviewErr('A clear justification (min 4 characters) is mandatory when modifying the amount.')
        return
      }
    }

    if (reviewAction === 'rejected' && reviewReason.trim().length < 4) {
      setReviewErr('A rejection reason (min 4 characters) is mandatory.')
      return
    }

    setReviewSaving(true)
    try {
      const res = await api.post(`/optimization/allocations/${reviewItem.id}/review`, {
        action: reviewAction,
        final_approved_amount: reviewAction === 'modified' ? Number(reviewAmount) : undefined,
        override_reason: reviewReason.trim() || 'Approved recommended subsidy amount after verification review.',
      })
      const finalAmt = Number(res.data.final_approved_amount ?? 0)
      setDecisionSummary({
        family_code: reviewItem.family_code,
        applicant_name: reviewItem.applicant_name,
        original_recommended: recAmt,
        final_approved: finalAmt,
        difference: finalAmt - recAmt,
        decision: reviewAction.toUpperCase(),
        justification: reviewReason.trim() || 'Approved recommended subsidy amount after verification review.',
        officer_id: user?.employee_id || 'Officer',
        timestamp: new Date().toLocaleString(),
      })
      setReviewItem(null)
      // Immediately refresh shared budget snapshot + run detail WITHOUT manual page reload!
      await loadSharedAndLatestRun(schemeId)
      setMsg(`Official decision saved for ${reviewItem.family_code}. District & scheme remaining budgets updated immediately.`)
    } catch (err) {
      setReviewErr(err.response?.data?.detail || 'Could not save officer decision.')
    } finally {
      setReviewSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0F2942] via-[#1E3A5F] to-[#4C1D95] text-white p-6 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-violet-100">
            <ShieldCheck className="h-3.5 w-3.5 text-amber-300" /> Google OR-Tools Classical Optimization &bull; Live Shared Database
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight mt-1.5">OR-Tools Optimizer</h1>
          <p className="text-xs sm:text-sm text-slate-200 mt-0.5">
            Find equitable welfare allocations within live West Godavari district (₹48,00,000) and scheme-level (₹2,50,000) budgets.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowHowItWorks((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 border border-white/25 hover:bg-white/25 px-4 py-2 text-xs font-bold text-white shrink-0"
        >
          <HelpCircle className="h-4 w-4" /> How It Works {showHowItWorks ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {showHowItWorks && (
        <div className="rounded-2xl border border-violet-200 bg-violet-50/70 p-5 space-y-3">
          <h2 className="text-sm font-bold text-violet-950">How NyayaSetu OR-Tools Allocation Works</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            {HOW_IT_WORKS_STEPS.map((stepText, idx) => (
              <div key={idx} className="rounded-lg bg-white border border-violet-200 p-3 flex items-start gap-2">
                <span className="h-5 w-5 rounded-full bg-violet-700 text-white text-[10px] font-bold flex items-center justify-center shrink-0">{idx + 1}</span>
                <span className="text-slate-900 leading-snug">{stepText}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && <Alert type="error">{error}</Alert>}
      {msg && <Alert type="success">{msg}</Alert>}

      {decisionSummary && (
        <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50/70 p-4 text-xs space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold text-emerald-900 flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4" /> Decision Saved — {decisionSummary.family_code} ({decisionSummary.applicant_name})
            </p>
            <button type="button" onClick={() => setDecisionSummary(null)} className="text-emerald-800 underline text-[11px] font-semibold">Dismiss</button>
          </div>
          <div className="grid sm:grid-cols-4 gap-2 text-emerald-950 pt-1">
            <p><strong>Recommended:</strong> {formatINR(decisionSummary.original_recommended)}</p>
            <p><strong>Final Approved:</strong> {formatINR(decisionSummary.final_approved)}</p>
            <p><strong>Difference:</strong> {decisionSummary.difference >= 0 ? '+' : ''}{formatINR(decisionSummary.difference)}</p>
            <p><strong>Decision:</strong> {decisionSummary.decision}</p>
          </div>
          <p className="text-emerald-900">
            <strong>Justification:</strong> {decisionSummary.justification} &bull; <strong>Officer:</strong> <span className="font-mono">{decisionSummary.officer_id}</span> &bull; {decisionSummary.timestamp}
          </p>
        </div>
      )}

      {/* Scheme Selector & Controls */}
      <div className="rounded-2xl border border-violet-200 bg-white p-5 shadow-sm grid sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end text-xs">
        <div>
          <label className="label-text" htmlFor="sim-scheme">Select Welfare Scheme</label>
          <select id="sim-scheme" className="input-field py-2 text-xs border-violet-200" value={schemeId} onChange={(e) => setSchemeId(e.target.value)}>
            <option value="">All District Schemes (Combined Pool)</option>
            {schemes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label-text" htmlFor="sim-bud">Optimization Budget Cap (INR)</label>
          <input id="sim-bud" type="number" min="0" className="input-field py-2 text-xs font-mono font-semibold" value={budgetLimit} onChange={(e) => setBudgetLimit(e.target.value)} />
          <p className="text-[10px] text-slate-500 mt-0.5">Auto-capped by available scheme &amp; district budgets.</p>
        </div>
        <div>
          <label className="label-text" htmlFor="sim-alpha">Priority Weight for Need (α)</label>
          <input id="sim-alpha" type="number" step="0.1" min="0.5" max="4" className="input-field py-2 text-xs" value={equityAlpha} onChange={(e) => setEquityAlpha(e.target.value)} />
        </div>
        <button
          type="button"
          disabled={running}
          onClick={executeSolver}
          className="w-full rounded-xl bg-violet-600 hover:bg-violet-700 text-white py-2.5 text-sm font-bold shadow transition inline-flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Play className="h-4 w-4" /> {running ? 'Running OR-Tools...' : 'Run OR-Tools'}
        </button>
      </div>

      {/* Dynamic Synchronized Budget Panel (Scheme + District) */}
      <div className="rounded-2xl border border-violet-200 bg-gradient-to-r from-white to-violet-50/70 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-violet-950 flex items-center gap-2">
            <Layers className="h-4 w-4 text-violet-600" />
            Live Budget Status — {shared?.scheme_name || 'All District Schemes'}
          </h2>
          <span className="rounded-full bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
            Single Source of Truth &bull; Recommendations Do Not Reduce Remaining Budget
          </span>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-white border border-slate-200 p-3.5">
            <p className="text-[10px] font-bold uppercase text-slate-500">District Total Budget</p>
            <p className="text-lg font-extrabold text-navy-900 mt-0.5">{formatINR(distTotal)}</p>
            <p className="text-[10px] text-slate-500">West Godavari combined pool</p>
          </div>
          <div className="rounded-xl bg-white border border-indigo-200 p-3.5">
            <p className="text-[10px] font-bold uppercase text-indigo-700">Approved So Far (District)</p>
            <p className="text-lg font-extrabold text-indigo-700 mt-0.5">{formatINR(distCommitted)}</p>
            <p className="text-[10px] text-slate-500">{shared?.district_approved_count || 0} approved record(s)</p>
          </div>
          <div className="rounded-xl bg-white border border-emerald-200 p-3.5">
            <p className="text-[10px] font-bold uppercase text-emerald-700">District Remaining Budget</p>
            <p className="text-lg font-extrabold text-emerald-700 mt-0.5">{formatINR(distRemaining)}</p>
            <p className="text-[10px] text-slate-500">{distUtilPct.toFixed(1)}% utilized</p>
          </div>
          <div className="rounded-xl bg-white border border-violet-200 p-3.5">
            <p className="text-[10px] font-bold uppercase text-violet-700">Recommended (Unapproved)</p>
            <p className="text-lg font-extrabold text-violet-700 mt-0.5">{formatINR(recommendedTotal)}</p>
            <p className="text-[10px] text-slate-500">Separate from committed budget</p>
          </div>
        </div>

        {/* Selected Scheme Budget Row */}
        {schemeId && (
          <div className="grid sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-violet-200/70">
            <div className="rounded-xl bg-violet-50 border border-violet-200 p-3">
              <p className="text-[10px] font-bold uppercase text-violet-800">Scheme Total Budget</p>
              <p className="text-base font-extrabold text-violet-950 mt-0.5">{formatINR(schemeTotal)}</p>
            </div>
            <div className="rounded-xl bg-violet-50 border border-violet-200 p-3">
              <p className="text-[10px] font-bold uppercase text-violet-800">Already Committed (This Scheme)</p>
              <p className="text-base font-extrabold text-indigo-800 mt-0.5">{formatINR(schemeCommitted)} ({shared?.scheme_approved_count || 0} apps)</p>
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
              <p className="text-[10px] font-bold uppercase text-emerald-800">Available Scheme Budget</p>
              <p className="text-base font-extrabold text-emerald-800 mt-0.5">{formatINR(schemeAvailable)} ({schemeUtilPct.toFixed(1)}% used)</p>
            </div>
          </div>
        )}

        <div>
          <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
            <div className="h-full bg-gradient-to-r from-violet-600 to-indigo-600 transition-all" style={{ width: `${Math.min(100, distUtilPct)}%` }} />
          </div>
          <p className="text-[11px] text-slate-500 mt-1">District Budget Utilization: <strong>{distUtilPct.toFixed(1)}%</strong> ({formatINR(distCommitted)} of {formatINR(distTotal)} committed).</p>
        </div>
      </div>

      {/* Accurate Full-DB Application Counts (ZERO hardcoded 6!) */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <SimpleMetricCard label="Total Apps (District)" value={dCounts.total_applications ?? 0} desc="All applications in database." icon={FileCheck2} tone="navy" />
        <SimpleMetricCard label={schemeId ? 'Eligible (Scheme)' : 'Eligible (All)'} value={sCounts.eligible_applications ?? 0} desc="Meet scheme rules." icon={CheckCircle2} tone="emerald" />
        <SimpleMetricCard label={schemeId ? 'Verified (Scheme)' : 'Verified (All)'} value={sCounts.verified_applications ?? 0} desc="Passed verification." icon={ShieldCheck} tone="blue" />
        <SimpleMetricCard label={schemeId ? 'Pending (Scheme)' : 'Pending (All)'} value={sCounts.pending_applications ?? 0} desc="Awaiting doc verification." icon={Clock} tone="amber" />
        <SimpleMetricCard label="Opt. Candidates" value={sCounts.optimization_candidates ?? 0} desc="Verified + eligible pool." icon={Users} tone="violet" />
        <SimpleMetricCard label="Recommended" value={recommendedCount} desc="Selected by latest run." icon={Wallet} tone="violet" />
      </div>

      {/* Simple Explanation */}
      {run && (
        <div className="rounded-2xl border border-violet-200 bg-violet-50/70 p-4 text-xs text-navy-900">
          <p className="font-bold flex items-center gap-1.5 mb-1"><Info className="h-4 w-4 text-violet-600" /> Latest OR-Tools Run Summary ({run.run_code})</p>
          <p>
            The system prioritized households using NAYANA AI vulnerability scores while respecting scheme eligibility, verification rules, and available budget.
            Processed <strong>{allocations.length}</strong> record(s), recommended <strong>{formatINR(recommendedTotal)}</strong> for <strong>{recommendedCount}</strong> household(s).
            Total committed district budget stands at <strong>{formatINR(distCommitted)}</strong> with <strong>{formatINR(distRemaining)}</strong> remaining.
          </p>
        </div>
      )}

      {/* Applicant Allocation Recommendations Table */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-navy-900">Applicant Allocation Recommendations</h2>
            <p className="text-[11px] text-slate-500">Shows real persisted approval statuses from the shared database.</p>
          </div>
          <select aria-label="Filter allocation status" className="input-field py-1.5 text-xs w-56" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">Show All ({allocations.length})</option>
            <option value="Recommended">Recommended</option>
            <option value="Pending verification">Pending verification</option>
            <option value="Not selected due to budget">Not selected due to budget</option>
            <option value="Ineligible">Ineligible</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
          </select>
        </div>
        <div className="table-scroll">
          <table className="w-full text-left text-xs">
            <thead className="bg-navy-900 text-white uppercase tracking-wide">
              <tr>
                <th className="px-3 py-3">Family ID</th>
                <th className="px-3 py-3">Applicant</th>
                <th className="px-3 py-3">NAYANA Score</th>
                <th className="px-3 py-3">Document Status</th>
                <th className="px-3 py-3">Eligibility</th>
                <th className="px-3 py-3">Requested Amount</th>
                <th className="px-3 py-3">Recommended Amount</th>
                <th className="px-3 py-3">Selection Status</th>
                <th className="px-3 py-3">Reason</th>
                <th className="px-3 py-3">Officer Review</th>
                <th className="px-3 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAllocations.length === 0 ? (
                <tr><td colSpan={11} className="px-4 py-8 text-center text-slate-500">Click &ldquo;Run OR-Tools&rdquo; above to generate recommendations for the selected scheme.</td></tr>
              ) : (
                filteredAllocations.slice(0, 60).map((a) => {
                  const info = classifyAllocationRow(a, schemeAvailable)
                  return (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5 font-mono font-semibold text-navy-900 whitespace-nowrap">{a.family_code}</td>
                      <td className="px-3 py-2.5 font-medium">{a.applicant_name}</td>
                      <td className="px-3 py-2.5"><VulnerabilityBar score={a.vulnerability_score} /></td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{info.docStatus}</td>
                      <td className="px-3 py-2.5 capitalize whitespace-nowrap">{(a.eligibility_status || '').replaceAll('_', ' ')}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{formatINR(a.requested_amount)}</td>
                      <td className="px-3 py-2.5 font-bold text-violet-700 whitespace-nowrap">{formatINR(a.recommended_amount)}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${info.selectionTone}`}>
                          {info.selectionLabel}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 max-w-[200px] text-slate-600">{info.reason}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap font-semibold text-slate-700">{info.reviewLabel}</td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <button type="button" onClick={() => openReviewModal(a)} className="btn-secondary text-[11px] py-1 px-2.5">
                          Review
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Human Review Popup */}
      <Modal
        open={!!reviewItem}
        onClose={() => setReviewItem(null)}
        title={`Officer Human Review — ${reviewItem?.family_code || ''}`}
        maxWidth="max-w-2xl"
      >
        {reviewItem && (() => {
          const recAmt = Number(reviewItem.recommended_amount || 0)
          const isPending = reviewItem.verification_result === 'pending' || reviewItem.eligibility_status === 'pending_verification'
          const isIneligible = reviewItem.eligibility_status === 'ineligible'
          const approveBlocked = recAmt <= 0 || isPending || isIneligible
          const modNum = Number(reviewAmount || 0)
          const diff = modNum - recAmt

          return (
            <form onSubmit={submitReview} className="space-y-4 text-xs">
              {reviewErr && <Alert type="error">{reviewErr}</Alert>}

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 grid sm:grid-cols-3 gap-2.5">
                <p><strong>Family ID:</strong> <span className="font-mono">{reviewItem.family_code}</span></p>
                <p><strong>Applicant:</strong> {reviewItem.applicant_name}</p>
                <p><strong>NAYANA Score:</strong> {Number(reviewItem.vulnerability_score).toFixed(1)}/100</p>
                <p><strong>Requested:</strong> {formatINR(reviewItem.requested_amount)}</p>
                <p><strong>Document Status:</strong> {reviewItem._meta?.docStatus}</p>
                <p><strong>Eligibility:</strong> <span className="capitalize">{(reviewItem.eligibility_status || '').replaceAll('_', ' ')}</span></p>
              </div>

              <div className="rounded-xl bg-violet-50 border border-violet-200 p-4 space-y-1.5">
                <div className="flex flex-wrap justify-between gap-2">
                  <p className="text-sm font-extrabold text-violet-800">Recommended Amount: {formatINR(recAmt)}</p>
                  <p className="font-semibold text-slate-700">District Remaining: {formatINR(distRemaining)}</p>
                </div>
                <p className="text-slate-700"><strong>Reason:</strong> {reviewItem._meta?.reason}</p>
              </div>

              {recAmt <= 0 && <Alert type="warning">Approval disabled (₹0 recommendation). {reviewItem._meta?.reason}</Alert>}
              {isPending && <Alert type="warning">Documents are still pending verification. Complete verification before approving.</Alert>}

              <div className="grid sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={approveBlocked}
                  onClick={() => { setReviewAction('approved'); setReviewAmount(String(recAmt)); setReviewErr('') }}
                  className={`rounded-xl border p-2.5 text-left font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed ${
                    reviewAction === 'approved' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white border-slate-300 text-navy-900 hover:bg-emerald-50'
                  }`}
                >
                  A. Approve Recommended
                </button>
                <button
                  type="button"
                  disabled={isPending || isIneligible}
                  onClick={() => { setReviewAction('modified'); setReviewErr('') }}
                  className={`rounded-xl border p-2.5 text-left font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed ${
                    reviewAction === 'modified' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white border-slate-300 text-navy-900 hover:bg-blue-50'
                  }`}
                >
                  B. Modify Amount
                </button>
                <button
                  type="button"
                  onClick={() => { setReviewAction('rejected'); setReviewErr('') }}
                  className={`rounded-xl border p-2.5 text-left font-semibold transition ${
                    reviewAction === 'rejected' ? 'bg-rose-600 text-white border-rose-600' : 'bg-white border-slate-300 text-navy-900 hover:bg-rose-50'
                  }`}
                >
                  C. Reject Recommendation
                </button>
              </div>

              {reviewAction === 'modified' && (
                <div className="rounded-xl bg-blue-50 border border-blue-200 p-3.5 space-y-2">
                  <label className="label-text" htmlFor="rv-mod-amt">Final Approved Amount (INR)</label>
                  <input id="rv-mod-amt" type="number" min="1" required className="input-field py-2 font-mono font-bold" value={reviewAmount} onChange={(e) => setReviewAmount(e.target.value)} />
                  <p className="text-[11px] text-slate-700">Difference from recommendation: <strong>{diff >= 0 ? '+' : ''}{formatINR(diff)}</strong></p>
                </div>
              )}

              <div>
                <label className="label-text" htmlFor="rv-just">{reviewAction === 'approved' ? 'Remarks (optional)' : 'Mandatory Justification / Reason *'}</label>
                <textarea id="rv-just" rows={3} required={reviewAction !== 'approved'} className="input-field" value={reviewReason} onChange={(e) => setReviewReason(e.target.value)} />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button type="button" onClick={() => setReviewItem(null)} className="btn-secondary text-xs">Cancel</button>
                <button type="submit" disabled={reviewSaving} className="btn-ink text-xs">
                  {reviewSaving ? 'Saving...' : 'Save Official Decision'}
                </button>
              </div>
            </form>
          )
        })()}
      </Modal>
    </div>
  )
}

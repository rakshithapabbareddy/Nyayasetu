import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Users,
  FileCheck2,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Wallet,
  Scale,
  ArrowRight,
  Activity,
  Bell,
  ClipboardCheck,
  Info,
  Sparkles,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api, formatINR } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { LoadingState } from '../../components/UI'

function MetricCard({ label, value, explanation, icon: Icon, tone = 'purple', to }) {
  const tones = {
    navy: 'bg-navy-900 text-white',
    purple: 'bg-violet-600 text-white',
    emerald: 'bg-emerald-600 text-white',
    amber: 'bg-amber-500 text-white',
    rose: 'bg-rose-600 text-white',
    indigo: 'bg-indigo-600 text-white',
  }
  const inner = (
    <div className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:shadow-md transition flex flex-col justify-between h-full ${to ? 'hover:border-violet-300 cursor-pointer' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
          <p className="mt-1.5 text-2xl font-extrabold tracking-tight text-navy-900">{value ?? 0}</p>
        </div>
        <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${tones[tone] || tones.purple}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <p className="mt-2.5 text-[11px] text-slate-500 leading-snug flex items-start gap-1">
        <Info className="h-3 w-3 mt-0.5 shrink-0 text-violet-500" />
        <span>{explanation}</span>
      </p>
    </div>
  )
  return to ? <Link to={to} className="block h-full">{inner}</Link> : inner
}

export function OfficerDashboard() {
  const { user } = useAuth()
  const [mandal, setMandal] = useState('ALL')
  const [mandals, setMandals] = useState([])
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/locations/west-godavari').then((r) => setMandals(r.data.mandals || [])).catch(() => {})
  }, [])

  useEffect(() => {
    setLoading(true)
    const params = mandal !== 'ALL' ? `?mandal=${encodeURIComponent(mandal)}` : ''
    api.get(`/officer/dashboard${params}`).then((r) => setData(r.data)).finally(() => setLoading(false))
  }, [mandal])

  if (loading && !data) return <LoadingState message="Loading West Godavari Overview Dashboard..." />

  const k = data?.kpis || {}
  const budgetUtilPct = k.available_budget > 0 ? Math.min(100, Math.round((k.allocated_budget / k.available_budget) * 100)) : 0
  const alerts = data?.alerts || []
  const activities = data?.recent_activities || []

  return (
    <div className="space-y-6">
      {/* 1. Navy & Purple Welcome Section */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0F2942] via-[#1E2F5B] to-[#4C1D95] text-white p-6 sm:p-7 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/20 px-3 py-1 text-[11px] font-semibold text-violet-100">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            West Godavari District Administration &bull; Live Database View
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Welcome, Officer! ({user?.full_name || 'Welfare Officer'})
          </h1>
          <p className="text-xs sm:text-sm text-slate-200 max-w-2xl">
            Employee ID: <span className="font-mono font-semibold text-white">{user?.employee_id}</span> &bull; {new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} &bull; West Godavari District
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <select
            aria-label="Filter by Mandal"
            className="rounded-xl border border-white/25 bg-white/10 text-white px-3.5 py-2.5 text-xs font-semibold backdrop-blur focus:outline-none focus:ring-2 focus:ring-violet-300"
            value={mandal}
            onChange={(e) => setMandal(e.target.value)}
          >
            <option value="ALL" className="text-navy-900">All 20 Mandals</option>
            {mandals.map((m) => (
              <option key={m.mandal} value={m.mandal} className="text-navy-900">
                {m.mandal} Mandal
              </option>
            ))}
          </select>
          <Link
            to="/officer/document-verification"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 border border-white/25 hover:bg-white/25 px-4 py-2.5 text-xs font-bold text-white transition"
          >
            <ClipboardCheck className="h-4 w-4" /> Verify Docs
          </Link>
          <Link
            to="/officer/applicants"
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-500 hover:bg-violet-600 px-4 py-2.5 text-xs font-bold text-white shadow-md transition"
          >
            Priority Queue <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* 2–6. Core Application Statistics Cards (Clickable -> Filtered Pages) */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          to="/officer/applicants"
          label="Total Applications"
          value={k.total_applications}
          explanation={`Submitted across ${k.total_registered_families} registered households in ${mandal === 'ALL' ? 'West Godavari' : mandal}.`}
          icon={FileCheck2}
          tone="navy"
        />
        <MetricCard
          to="/officer/document-verification"
          label="Pending Verification"
          value={k.pending_verification}
          explanation="Applications awaiting initial document verification by an authorized officer."
          icon={Clock}
          tone="amber"
        />
        <MetricCard
          to="/officer/document-verification"
          label="Verified Applications"
          value={k.verified_applications}
          explanation="Applications whose submitted documents passed officer verification checks."
          icon={CheckCircle2}
          tone="emerald"
        />
        <MetricCard
          to="/officer/subsidies"
          label="Completed Applications"
          value={k.completed_applications}
          explanation="Applications with a finalized officer decision (approved, rejected, or verified)."
          icon={ClipboardCheck}
          tone="purple"
        />
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          to="/officer/applicants"
          label="Pending Reviews"
          value={k.pending_reviews}
          explanation={`Records requiring active officer review (${k.pending_medical_certificates || 0} medical certs pending).`}
          icon={Users}
          tone="indigo"
        />
        <MetricCard
          to="/officer/vulnerability"
          label="High-Priority Families"
          value={k.high_priority}
          explanation={`NAYANA score ≥ 70 • Medium: ${k.medium_priority} • Low: ${k.low_priority}.`}
          icon={AlertTriangle}
          tone="rose"
        />
        <MetricCard
          to="/officer/budgets"
          label="Available District Budget"
          value={formatINR(k.available_budget)}
          explanation={`Remaining unallocated funds: ${formatINR(k.remaining_budget)} (${budgetUtilPct}% utilized).`}
          icon={Wallet}
          tone="purple"
        />
        <MetricCard
          to="/officer/document-verification"
          label="Document Mismatches"
          value={k.mismatch_applications}
          explanation={`Flagged records needing correction • ${k.pending_appeals || 0} pending appeal(s).`}
          icon={Scale}
          tone="amber"
        />
      </div>

      {/* 7 & 8. Charts Row: Priority Classification & Mandal Breakdown */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-3">
            <h2 className="text-base font-bold text-navy-900">Priority Classification</h2>
            <p className="text-xs text-slate-500">Multidimensional household tiers computed dynamically by NAYANA AI.</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data?.priority_distribution || []}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={88}
                  paddingAngle={4}
                >
                  {(data?.priority_distribution || []).map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-3">
            <h2 className="text-base font-bold text-navy-900">Mandal-wise Verification Status</h2>
            <p className="text-xs text-slate-500">Top West Godavari mandals showing Verified, Pending, and Mismatched records.</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.mandal_breakdown || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="mandal" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={52} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="verified" name="Verified" stackId="a" fill="#10B981" />
                <Bar dataKey="pending" name="Pending" stackId="a" fill="#7C3AED" />
                <Bar dataKey="mismatch" name="Mismatch" stackId="a" fill="#F43F5E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Budget Overview Bar */}
      <div className="rounded-2xl border border-violet-200 bg-gradient-to-r from-white to-violet-50/70 p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-base font-bold text-navy-900 flex items-center gap-2">
              <Wallet className="h-4 w-4 text-violet-600" /> District Budget Overview
            </h2>
            <p className="text-xs text-slate-600">Shared centralized funding pool synchronized live with OR-Tools optimization and approved allocations.</p>
          </div>
          <Link to="/officer/budgets" className="text-xs font-bold text-violet-700 hover:underline inline-flex items-center gap-1">
            Manage Budgets <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="grid sm:grid-cols-3 gap-4 mb-3 text-xs">
          <div className="rounded-xl bg-white border border-slate-200 p-3.5">
            <p className="text-slate-500">Total Available</p>
            <p className="text-lg font-extrabold text-navy-900 mt-0.5">{formatINR(k.available_budget)}</p>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 p-3.5">
            <p className="text-slate-500">Allocated Funds</p>
            <p className="text-lg font-extrabold text-violet-700 mt-0.5">{formatINR(k.allocated_budget)}</p>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 p-3.5">
            <p className="text-slate-500">Remaining Balance</p>
            <p className="text-lg font-extrabold text-emerald-700 mt-0.5">{formatINR(k.remaining_budget)}</p>
          </div>
        </div>
        <div className="h-3 w-full rounded-full bg-slate-200 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-violet-600 to-indigo-600 transition-all"
            style={{ width: `${budgetUtilPct}%` }}
          />
        </div>
        <p className="text-[11px] text-slate-500 mt-1.5 font-medium">{budgetUtilPct}% of total district welfare budget currently allocated.</p>
      </div>

      {/* 9 & 10. Recent Activities & Important Alerts */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-navy-900 mb-1 flex items-center gap-2">
            <Activity className="h-4 w-4 text-violet-600" /> Recent Activities
          </h2>
          <p className="text-xs text-slate-500 mb-4">Latest verified system events and officer actions from the audit log.</p>
          <div className="divide-y divide-slate-100 text-xs">
            {activities.length === 0 ? (
              <p className="py-6 text-center text-slate-500">No recent activities recorded yet.</p>
            ) : (
              activities.map((act) => (
                <div key={act.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-navy-900 truncate">{act.action}</p>
                    <p className="text-slate-500">
                      Actor: <span className="font-mono text-navy-800">{act.actor}</span>
                      {act.entity_id ? ` • Ref: ${act.entity_id}` : ''}
                    </p>
                  </div>
                  <span className="text-[10px] text-slate-400 whitespace-nowrap">
                    {act.created_at ? new Date(act.created_at).toLocaleString() : ''}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-navy-900 mb-1 flex items-center gap-2">
            <Bell className="h-4 w-4 text-amber-500" /> Important Alerts &amp; Notifications
          </h2>
          <p className="text-xs text-slate-500 mb-4">Actionable queues computed dynamically from live database state.</p>
          <div className="space-y-3">
            {alerts.length === 0 ? (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-xs text-emerald-800 font-semibold">
                All queues are currently up to date.
              </div>
            ) : (
              alerts.map((al, idx) => {
                const cls =
                  al.severity === 'high'
                    ? 'border-rose-200 bg-rose-50 text-rose-900'
                    : al.severity === 'warning'
                      ? 'border-amber-200 bg-amber-50 text-amber-900'
                      : 'border-violet-200 bg-violet-50 text-violet-900'
                return (
                  <Link
                    key={idx}
                    to={al.link}
                    className={`block rounded-xl border p-3.5 hover:shadow-sm transition ${cls}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold">{al.title}</p>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                    </div>
                    <p className="text-[11px] mt-1 opacity-85">{al.message}</p>
                  </Link>
                )
              })
            )}
          </div>
        </div>
      </div>

      {/* Top Requested Welfare Schemes */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-bold text-navy-900 mb-1">Top Requested Welfare Schemes</h2>
        <p className="text-xs text-slate-500 mb-4">Live count of submitted applications grouped by scheme.</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {(data?.scheme_breakdown || []).map((s) => (
            <div key={s.scheme} className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-navy-900 truncate">{s.scheme}</span>
              <span className="rounded-lg bg-violet-100 text-violet-800 px-2.5 py-0.5 text-sm font-extrabold">{s.count}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

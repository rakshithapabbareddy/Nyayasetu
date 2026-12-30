import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Users, FileCheck2, AlertTriangle, CheckCircle2, Clock, Wallet, Scale, ArrowRight } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api, formatINR } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { LoadingState, PageHeader, StatCard } from '../../components/UI'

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

  if (loading && !data) return <LoadingState message="Loading West Godavari Officer Dashboard..." />
  const k = data?.kpis || {}

  return (
    <div>
      <PageHeader
        title="West Godavari Welfare Officer Dashboard"
        subtitle={`Officer: ${user?.full_name} (${user?.employee_id}) • West Godavari District Administration`}
        actions={
          <div className="flex gap-2">
            <select aria-label="Filter by Mandal" className="input-field w-48 py-2 text-xs" value={mandal} onChange={(e) => setMandal(e.target.value)}>
              <option value="ALL">All 20 Mandals</option>
              {mandals.map((m) => <option key={m.mandal} value={m.mandal}>{m.mandal} Mandal</option>)}
            </select>
            <Link to="/officer/applicants" className="btn-primary text-xs py-2">
              Open Priority Queue <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        }
      />

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        <StatCard label="Total Applications" value={k.total_applications} sub={`${k.total_registered_families} families registered`} icon={FileCheck2} accent="orange" />
        <StatCard label="Pending Verification" value={k.pending_verification} sub="Awaiting officer review" icon={Clock} accent="amber" />
        <StatCard label="Verified Applications" value={k.verified_applications} sub="Approved by officer" icon={CheckCircle2} accent="emerald" />
        <StatCard label="Document Mismatches" value={k.mismatch_applications} sub="Flagged for correction" icon={AlertTriangle} accent="rose" />
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard label="High Priority" value={k.high_priority} sub="Score ≥ 62 (NAYANA)" icon={AlertTriangle} accent="rose" />
        <StatCard label="Medium / Low Priority" value={`${k.medium_priority} / ${k.low_priority}`} sub="38–61 med • <38 low" icon={Users} accent="orange" />
        <StatCard label="District Budget" value={formatINR(k.available_budget)} sub={`Remaining: ${formatINR(k.remaining_budget)}`} icon={Wallet} accent="navy" />
        <StatCard label="Pending Appeals" value={k.pending_appeals} sub="Human review queue" icon={Scale} accent="amber" />
      </div>

      <div className="grid lg:grid-cols-2 gap-6 mb-6">
        <div className="card p-6">
          <h2 className="text-base font-bold text-brand-ink mb-1">Priority Classification Distribution</h2>
          <p className="text-xs text-brand-muted mb-3">High, Medium &amp; Low Priority households (NAYANA multidimensional score)</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data?.priority_distribution || []} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={56} outerRadius={92} paddingAngle={3}>
                  {(data?.priority_distribution || []).map((entry, idx) => <Cell key={idx} fill={entry.color} />)}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-6">
          <h2 className="text-base font-bold text-brand-ink mb-1">Top West Godavari Mandals — Verification Status</h2>
          <p className="text-xs text-brand-muted mb-3">Applications by mandal (Verified / Pending / Mismatch)</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.mandal_breakdown || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#FDE68A" />
                <XAxis dataKey="mandal" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={55} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="verified" name="Verified" stackId="a" fill="#16A34A" />
                <Bar dataKey="pending" name="Pending" stackId="a" fill="#F59E0B" />
                <Bar dataKey="mismatch" name="Mismatch" stackId="a" fill="#DC2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="card p-6">
        <h2 className="text-base font-bold text-brand-ink mb-4">Top Requested Welfare Schemes</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {(data?.scheme_breakdown || []).map((s) => (
            <div key={s.scheme} className="rounded-xl bg-brand-cream border border-amber-200 p-3.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-brand-ink truncate">{s.scheme}</span>
              <span className="text-base font-extrabold text-amber-700">{s.count}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

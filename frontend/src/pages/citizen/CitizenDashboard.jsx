import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FileText, Home, BrainCircuit, CheckCircle2, Sparkles, ArrowRight } from 'lucide-react'
import { api, formatINR } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { Alert, LoadingState, PageHeader, StatCard, StatusBadge, VulnerabilityBar } from '../../components/UI'

export function CitizenDashboard() {
  const { user } = useAuth()
  const [families, setFamilies] = useState([])
  const [applications, setApplications] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([api.get('/families/me'), api.get('/applications/me')])
      .then(([f, a]) => {
        setFamilies(f.data)
        setApplications(a.data)
      })
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <LoadingState message="Loading your citizen dashboard..." />

  const fam = families[0]
  const assessment = fam?.latest_assessment
  const approvedTotal = applications.reduce((s, a) => s + Number(a.approved_amount || 0), 0)

  return (
    <div>
      <PageHeader
        title={`Namaste, ${user?.full_name || 'Citizen'}`}
        subtitle={`Person ID: ${user?.person_id} • ${fam?.mandal || user?.mandal || 'West Godavari'}, Andhra Pradesh`}
        actions={
          <>
            <Link to="/citizen/family" className="btn-secondary text-xs"><Home className="h-4 w-4" /> Family Registration</Link>
            <Link to="/citizen/apply" className="btn-primary text-xs"><FileText className="h-4 w-4" /> Apply for Schemes</Link>
          </>
        }
      />

      {!fam && (
        <Alert type="warning" title="Complete Your 5-Step Family Registration" className="mb-5">
          Register your household details, documents, and confirm your submission so NAYANA can assess your vulnerability.{' '}
          <Link to="/citizen/family" className="font-semibold underline">Start Registration →</Link>
        </Alert>
      )}

      {fam && !fam.citizen_confirmed && (
        <Alert type="warning" title="Pending Your Final Confirmation" className="mb-5">
          Review all entered details and click <strong>Confirm and Proceed</strong> on Step 6 to trigger your AI vulnerability assessment.
        </Alert>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard label="Family Status" value={fam ? (fam.citizen_confirmed ? 'Confirmed' : 'Draft') : 'Not Started'} sub={fam?.family_code || 'Register household'} icon={Home} accent="orange" />
        <StatCard label="NAYANA Priority" value={assessment ? `${assessment.total_score.toFixed(1)}/100` : 'Awaiting'} sub={assessment?.priority_tier || 'Confirm profile first'} icon={BrainCircuit} accent="amber" />
        <StatCard label="Govt. Verification" value={(fam?.verification_status || 'pending').toUpperCase()} sub="Officer review required" icon={CheckCircle2} accent={fam?.verification_status === 'verified' ? 'emerald' : 'orange'} />
        <StatCard label="Approved Assistance" value={formatINR(approvedTotal)} sub={`${applications.length} application(s)`} icon={FileText} accent="emerald" />
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-brand-ink">Multidimensional Vulnerability Analysis</h2>
              <p className="text-xs text-brand-muted">Explains complete household factors — never income or ration card colour alone.</p>
            </div>
            {assessment && <StatusBadge status={assessment.priority_tier} />}
          </div>

          {!assessment ? (
            <p className="text-sm text-brand-muted py-6">Complete and confirm your family registration to view your vulnerability analysis.</p>
          ) : (
            <>
              <div className="rounded-xl bg-brand-peach/60 border border-amber-200 p-4 text-xs text-brand-ink">{assessment.explanation_summary}</div>
              <div className="space-y-2.5">
                {assessment.factors.map((f) => (
                  <div key={f.factor_key} className="grid sm:grid-cols-12 items-center gap-2 text-xs border-b border-amber-100 pb-2">
                    <div className="sm:col-span-4 font-semibold text-brand-ink">{f.factor_label}</div>
                    <div className="sm:col-span-3 text-brand-muted truncate">{f.raw_value}</div>
                    <div className="sm:col-span-3"><VulnerabilityBar score={f.normalized_score} /></div>
                    <div className="sm:col-span-2 sm:text-right font-bold text-amber-700">+{f.weighted_contribution.toFixed(1)} pts</div>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-brand-muted">{assessment.limitations_note}</p>
            </>
          )}
        </div>

        <div className="space-y-5">
          <div className="card p-5">
            <h2 className="text-sm font-bold text-brand-ink mb-3 flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-amber-500" /> AI Recommended Schemes
            </h2>
            {(assessment?.recommended_schemes || []).length === 0 ? (
              <p className="text-xs text-brand-muted">Confirm your family details to receive tailored scheme recommendations.</p>
            ) : (
              <div className="space-y-2">
                {assessment.recommended_schemes.slice(0, 4).map((r) => (
                  <div key={r.scheme_id} className="rounded-xl bg-brand-cream border border-amber-200 p-3 text-xs">
                    <p className="font-bold text-brand-ink">{r.name}</p>
                    <p className="text-brand-muted mt-0.5">{r.reason}</p>
                  </div>
                ))}
                <Link to="/citizen/apply" className="text-xs font-semibold text-amber-700 hover:underline inline-flex items-center gap-1 pt-1">
                  Apply for schemes <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

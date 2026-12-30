import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BrainCircuit, ArrowRight, CheckCircle2 } from 'lucide-react'
import { api } from '../services/api'
import { PublicHeader } from '../components/PublicHeader'
import { PublicFooter } from '../components/PublicFooter'
import { Alert, StatusBadge, VulnerabilityBar } from '../components/UI'

export function CheckEligibilityPage() {
  const [form, setForm] = useState({
    annual_income: 400000,
    family_size: 5,
    earning_members: 1,
    dependents_count: 4,
    children_count: 2,
    elderly_dependents: 1,
    single_earner: true,
    significant_responsibilities: true,
    ration_card_type: 'pink',
    monthly_medical_expenses: 6500,
    has_disability: true,
    disability_severity: 'moderate',
    employment_status: 'informal',
    housing_condition: 'pucca_rented',
    sanitation_access: true,
    existing_benefits: [],
  })
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)

  const check = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      const res = await api.post('/eligibility/preview', {
        ...form,
        annual_income: Number(form.annual_income),
        family_size: Number(form.family_size),
        earning_members: Number(form.earning_members),
        dependents_count: Number(form.dependents_count),
        children_count: Number(form.children_count),
        elderly_dependents: Number(form.elderly_dependents),
        monthly_medical_expenses: Number(form.monthly_medical_expenses),
      })
      setResult(res.data)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-brand-cream">
      <PublicHeader />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="mb-7 max-w-2xl">
          <span className="text-xs font-bold uppercase tracking-wider text-amber-600">Self-Check Preview</span>
          <h1 className="text-3xl font-extrabold text-brand-ink mt-1">Check Multidimensional Vulnerability &amp; Schemes</h1>
          <p className="mt-1 text-sm text-brand-muted">
            See how NAYANA evaluates your complete family circumstances rather than income or ration card colour alone.
          </p>
        </div>

        <div className="grid lg:grid-cols-12 gap-6">
          <form onSubmit={check} className="lg:col-span-6 card p-6 space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="label-text" htmlFor="ce-inc">Annual Family Income (INR)</label>
                <input id="ce-inc" type="number" min="0" className="input-field" value={form.annual_income} onChange={(e) => setForm({ ...form, annual_income: e.target.value })} />
              </div>
              <div>
                <label className="label-text" htmlFor="ce-rc">Ration Card Type</label>
                <select id="ce-rc" className="input-field" value={form.ration_card_type} onChange={(e) => setForm({ ...form, ration_card_type: e.target.value })}>
                  <option value="white">White / Rice Card</option>
                  <option value="pink">Pink Card</option>
                  <option value="yellow">Yellow Card</option>
                  <option value="annapurna">Annapurna Card</option>
                  <option value="none">No Ration Card (Income Cert)</option>
                </select>
              </div>
              <div>
                <label className="label-text" htmlFor="ce-size">Family Size</label>
                <input id="ce-size" type="number" min="1" className="input-field" value={form.family_size} onChange={(e) => setForm({ ...form, family_size: e.target.value })} />
              </div>
              <div>
                <label className="label-text" htmlFor="ce-earn">Earning Members</label>
                <input id="ce-earn" type="number" min="0" className="input-field" value={form.earning_members} onChange={(e) => setForm({ ...form, earning_members: e.target.value })} />
              </div>
              <div>
                <label className="label-text" htmlFor="ce-dep">Dependent Members</label>
                <input id="ce-dep" type="number" min="0" className="input-field" value={form.dependents_count} onChange={(e) => setForm({ ...form, dependents_count: e.target.value })} />
              </div>
              <div>
                <label className="label-text" htmlFor="ce-med">Monthly Medical Expenses (INR)</label>
                <input id="ce-med" type="number" min="0" className="input-field" value={form.monthly_medical_expenses} onChange={(e) => setForm({ ...form, monthly_medical_expenses: e.target.value })} />
              </div>
              <div>
                <label className="label-text" htmlFor="ce-emp">Employment Status</label>
                <select id="ce-emp" className="input-field" value={form.employment_status} onChange={(e) => setForm({ ...form, employment_status: e.target.value })}>
                  <option value="unemployed">Unemployed</option>
                  <option value="daily_wage">Daily Wage</option>
                  <option value="agricultural_labour">Agricultural Labour</option>
                  <option value="small_farmer">Small Farmer</option>
                  <option value="informal">Informal</option>
                  <option value="salaried_low">Low-Income Salaried</option>
                  <option value="salaried_stable">Stable Salaried</option>
                </select>
              </div>
              <div>
                <label className="label-text" htmlFor="ce-house">Housing Condition</label>
                <select id="ce-house" className="input-field" value={form.housing_condition} onChange={(e) => setForm({ ...form, housing_condition: e.target.value })}>
                  <option value="homeless">Homeless</option>
                  <option value="kutcha">Kutcha</option>
                  <option value="semi_pucca">Semi-Pucca</option>
                  <option value="pucca_rented">Pucca (Rented)</option>
                  <option value="pucca_owned">Pucca (Owned)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs font-medium text-brand-ink">
              <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.single_earner} onChange={(e) => setForm({ ...form, single_earner: e.target.checked })} /> Single earning member</label>
              <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.significant_responsibilities} onChange={(e) => setForm({ ...form, significant_responsibilities: e.target.checked })} /> Significant responsibilities</label>
              <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.has_disability} onChange={(e) => setForm({ ...form, has_disability: e.target.checked })} /> Family member with PwBD</label>
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full">
              <BrainCircuit className="h-4 w-4" /> {loading ? 'Calculating...' : 'Preview Vulnerability & Matching Schemes'}
            </button>
          </form>

          <div className="lg:col-span-6 space-y-4">
            {!result ? (
              <div className="card p-10 text-center text-sm text-brand-muted">
                Adjust the household factors on the left and click <strong>Preview</strong> to see how income, dependants, medical burden, and disability combine.
              </div>
            ) : (
              <>
                <div className="card p-6 border-2 border-amber-300">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <p className="text-xs font-bold uppercase text-amber-700">Preview Score</p>
                      <p className="text-4xl font-extrabold text-brand-ink">{result.total_score.toFixed(1)}<span className="text-lg text-brand-muted">/100</span></p>
                    </div>
                    <StatusBadge status={result.priority_tier} />
                  </div>
                  <p className="text-xs text-brand-ink mb-4">{result.explanation_summary}</p>
                  <div className="space-y-2">
                    {result.factors.slice(0, 5).map((f) => (
                      <div key={f.factor_key} className="flex items-center justify-between gap-3 text-xs">
                        <span className="font-medium text-brand-ink truncate w-48">{f.factor_label}</span>
                        <VulnerabilityBar score={f.normalized_score} />
                        <span className="font-bold text-amber-700 w-14 text-right">+{f.weighted_contribution.toFixed(1)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="card p-5">
                  <h2 className="text-sm font-bold text-brand-ink mb-3 flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Potentially Suitable Schemes ({result.potentially_suitable_schemes.length})
                  </h2>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {result.potentially_suitable_schemes.map((s) => (
                      <div key={s.id} className="rounded-xl bg-brand-cream border border-amber-200 px-3.5 py-2.5 text-xs">
                        <p className="font-bold text-brand-ink">{s.name}</p>
                        <p className="text-brand-muted">{s.category} &bull; {s.department}</p>
                      </div>
                    ))}
                  </div>
                  <Link to="/register/citizen" className="btn-primary w-full mt-4 text-xs">
                    Register &amp; Confirm Family to Apply Formally <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <Alert type="warning" className="text-xs">{result.disclaimer}</Alert>
              </>
            )}
          </div>
        </div>
      </div>
      <PublicFooter />
    </div>
  )
}

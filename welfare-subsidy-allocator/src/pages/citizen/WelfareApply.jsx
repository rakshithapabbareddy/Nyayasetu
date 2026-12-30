import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Send, Info, Search, Sparkles, AlertTriangle, ExternalLink } from 'lucide-react'
import { api } from '../../services/api'
import { Alert, LoadingState, Modal, PageHeader, StatusBadge } from '../../components/UI'

export function WelfareApply() {
  const navigate = useNavigate()
  const [schemes, setSchemes] = useState([])
  const [families, setFamilies] = useState([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('ALL')
  const [selectedScheme, setSelectedScheme] = useState(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([api.get('/schemes'), api.get('/families/me')])
      .then(([s, f]) => {
        setSchemes(s.data.filter((x) => x.is_active))
        setFamilies(f.data)
      })
      .finally(() => setLoading(false))
  }, [])

  const fam = families[0]
  const recIds = new Set((fam?.latest_assessment?.recommended_schemes || []).map((r) => r.scheme_id))
  const categories = ['ALL', ...Array.from(new Set(schemes.map((s) => s.category)))]

  const filtered = schemes.filter((s) => {
    if (category !== 'ALL' && s.category !== category) return false
    if (search.trim()) {
      const q = search.toLowerCase()
      return s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q) || s.department.toLowerCase().includes(q)
    }
    return true
  })

  const handleApply = async () => {
    if (!fam || !selectedScheme) return
    setSubmitting(true)
    setError('')
    try {
      await api.post('/applications', { family_id: fam.id, scheme_id: selectedScheme.id })
      setSelectedScheme(null)
      navigate('/citizen/applications')
    } catch (err) {
      setError(err.response?.data?.detail || 'Application submission failed.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <LoadingState message="Loading welfare schemes..." />

  return (
    <div>
      <PageHeader
        title="Apply for Welfare Schemes"
        subtitle="Select suitable schemes based on your confirmed household profile. Subsidy allocations are determined by vulnerability rules & officer review — never citizen-requested amounts."
      />

      {!fam && (
        <Alert type="warning" title="Family Registration Required" className="mb-5">
          Please complete your 5-step family registration and final confirmation before applying.{' '}
          <Link to="/citizen/family" className="font-semibold underline">Go to Family Registration →</Link>
        </Alert>
      )}

      {fam && !fam.citizen_confirmed && (
        <Alert type="warning" title="Final Confirmation Pending" className="mb-5">
          <AlertTriangle className="h-4 w-4 inline mr-1" />
          Your family profile <strong>{fam.family_code}</strong> is saved as a draft. Please complete Step 6 (Final Review &amp; Confirmation) before submitting scheme applications.{' '}
          <Link to="/citizen/family" className="font-semibold underline">Review &amp; Confirm Now →</Link>
        </Alert>
      )}

      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-amber-600 absolute left-3.5 top-3.5" />
          <input className="input-field pl-10" placeholder="Search 18 schemes..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="input-field sm:w-64" value={category} onChange={(e) => setCategory(e.target.value)}>
          {categories.map((c) => <option key={c} value={c}>{c === 'ALL' ? 'All Categories' : c}</option>)}
        </select>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((s) => {
          const isRec = recIds.has(s.id)
          return (
            <div key={s.id} className={`card p-5 flex flex-col justify-between ${isRec ? 'border-2 border-amber-400 bg-white' : ''}`}>
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <span className="inline-flex rounded-full bg-brand-peach px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">{s.category}</span>
                  {isRec && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                      <Sparkles className="h-3 w-3" /> Recommended
                    </span>
                  )}
                </div>
                <h2 className="text-base font-bold text-brand-ink leading-snug">{s.name}</h2>
                <p className="text-[11px] text-amber-700 font-medium mt-0.5">{s.department}</p>
                <p className="mt-2 text-xs text-brand-muted">{s.description}</p>
                <div className="mt-3 rounded-xl bg-brand-cream border border-amber-100 p-3 text-[11px] space-y-1">
                  <p className="font-bold text-brand-ink flex items-center gap-1"><Info className="h-3.5 w-3.5 text-amber-600" /> Benefits &amp; Rules</p>
                  <p>{s.benefits_provided}</p>
                  {s.max_income_limit && <p>• Income limit: ≤ ₹{Number(s.max_income_limit).toLocaleString('en-IN')}/yr</p>}
                  {s.requires_disability && <p>• Benchmark disability (PwBD + UDID) required</p>}
                  {s.requires_medical_need && <p>• Supporting government hospital medical documentation required</p>}
                </div>
              </div>
              <div className="mt-4 flex gap-2">
                {s.official_url && (
                  <a href={s.official_url} target="_blank" rel="noreferrer" className="btn-secondary text-xs py-2 px-3" aria-label="Official portal">
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  disabled={!fam || !fam.citizen_confirmed}
                  onClick={() => { setError(''); setSelectedScheme(s) }}
                  className="btn-primary flex-1 text-xs py-2"
                >
                  <Send className="h-3.5 w-3.5" /> Apply for Scheme
                </button>
              </div>
            </div>
          )
        })}
      </div>

      <Modal open={!!selectedScheme} onClose={() => setSelectedScheme(null)} title={`Confirm Scheme Application`} maxWidth="max-w-lg">
        {selectedScheme && (
          <div className="space-y-4 text-xs">
            {error && <Alert type="error">{error}</Alert>}
            <p className="text-sm font-bold text-brand-ink">{selectedScheme.name}</p>
            <p className="text-brand-muted">{selectedScheme.benefits_provided}</p>
            <Alert type="info">
              You are applying using confirmed household <strong>{fam?.family_code}</strong> ({fam?.mandal}, West Godavari).
              <br /><br />
              <strong>Note:</strong> You do not need to enter a subsidy amount. Final verification and benefit allocation are decided by authorized West Godavari government welfare officers under official scheme rules.
            </Alert>
            <div className="flex items-center justify-between bg-brand-cream rounded-xl p-3 border border-amber-200">
              <span>AI Priority Reference:</span>
              <StatusBadge status={fam?.latest_assessment?.priority_tier || 'Pending'} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSelectedScheme(null)} className="btn-secondary text-xs">Cancel</button>
              <button type="button" disabled={submitting} onClick={handleApply} className="btn-primary text-xs">
                {submitting ? 'Submitting...' : 'Submit Application'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

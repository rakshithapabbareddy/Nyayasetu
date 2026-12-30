import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Search, ExternalLink, FileText, ArrowRight, Building2 } from 'lucide-react'
import { api } from '../services/api'
import { PublicHeader } from '../components/PublicHeader'
import { PublicFooter } from '../components/PublicFooter'
import { LoadingState, Modal, StatusBadge } from '../components/UI'

export function SchemesPage() {
  const [searchParams] = useSearchParams()
  const [schemes, setSchemes] = useState([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState(searchParams.get('category') || 'ALL')
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const paramCat = searchParams.get('category')
    if (paramCat) setCategory(paramCat)
  }, [searchParams])

  useEffect(() => {
    api.get('/schemes').then((r) => setSchemes(r.data)).finally(() => setLoading(false))
  }, [])

  const categories = ['ALL', ...Array.from(new Set(schemes.map((s) => s.category)))]

  const filtered = schemes.filter((s) => {
    if (category !== 'ALL' && s.category !== category) return false
    if (search.trim()) {
      const q = search.toLowerCase()
      return (
        s.name.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q)
      )
    }
    return true
  })

  return (
    <div className="min-h-screen bg-brand-cream">
      <PublicHeader />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-amber-600">Andhra Pradesh &amp; Central Government</span>
            <h1 className="text-3xl font-extrabold text-brand-ink mt-1">Government Welfare Schemes ({schemes.length})</h1>
            <p className="mt-1 text-sm text-brand-muted">
              Browse authentic state and central schemes across education, health, disability, housing, women, agriculture, livelihood, and pensions.
            </p>
          </div>
          <div className="relative w-full md:w-80">
            <Search className="h-4 w-4 text-amber-600 absolute left-3.5 top-3.5" />
            <input
              type="text"
              placeholder="Search schemes or categories..."
              className="input-field pl-10"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex flex-wrap gap-2 mb-7">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition ${
                category === cat
                  ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                  : 'bg-white text-brand-ink border-amber-200 hover:bg-brand-peach'
              }`}
            >
              {cat === 'ALL' ? `All Schemes (${schemes.length})` : cat}
            </button>
          ))}
        </div>

        {loading ? (
          <LoadingState message="Loading welfare schemes catalogue..." />
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((s) => (
              <div key={s.id} className="card p-6 flex flex-col justify-between hover:border-amber-400 hover:shadow-md transition">
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2.5">
                    <span className="inline-flex rounded-full bg-brand-peach px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 border border-amber-200">
                      {s.category}
                    </span>
                    <StatusBadge status={s.is_active ? 'Active' : 'Closed'} />
                  </div>
                  <h2 className="text-base font-bold text-brand-ink leading-snug">{s.name}</h2>
                  <p className="mt-1 text-[11px] text-amber-700 font-medium flex items-center gap-1">
                    <Building2 className="h-3.5 w-3.5 shrink-0" /> {s.department}
                  </p>
                  <p className="mt-2.5 text-xs text-brand-muted leading-relaxed">{s.description}</p>
                  <div className="mt-3 rounded-xl bg-brand-cream border border-amber-100 p-3 text-xs text-brand-ink">
                    <strong>Key Benefit:</strong> {s.benefits_provided}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-amber-100 flex items-center gap-2">
                  <button type="button" onClick={() => setSelected(s)} className="btn-secondary flex-1 text-xs py-2">
                    <FileText className="h-3.5 w-3.5" /> Full Details
                  </button>
                  <Link to="/citizen/apply" className="btn-primary flex-1 text-xs py-2">
                    Apply <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={!!selected} onClose={() => setSelected(null)} title={selected?.name || 'Scheme Details'} maxWidth="max-w-2xl">
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full bg-brand-peach px-3 py-1 font-semibold text-amber-800">{selected.category}</span>
              <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-brand-ink">{selected.code}</span>
              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 font-semibold text-emerald-700">
                {selected.is_official_info ? 'Official Scheme Info (Prototype Integration)' : 'Prototype Example'}
              </span>
            </div>
            <p className="text-sm text-brand-ink">{selected.description}</p>
            <div className="grid sm:grid-cols-2 gap-3 bg-brand-cream rounded-xl border border-amber-200 p-4">
              <div><strong className="block text-amber-800 mb-0.5">Department</strong>{selected.department}</div>
              <div><strong className="block text-amber-800 mb-0.5">Target Beneficiaries</strong>{selected.target_beneficiaries}</div>
              <div><strong className="block text-amber-800 mb-0.5">Eligibility Summary</strong>{selected.eligibility_summary}</div>
              <div><strong className="block text-amber-800 mb-0.5">Benefits Provided</strong>{selected.benefits_provided}</div>
            </div>
            <div>
              <h3 className="font-bold text-brand-ink mb-1.5">Required Documents</h3>
              <ul className="space-y-1 text-brand-muted">
                {(selected.required_documents || []).map((d, i) => <li key={i}>• {d}</li>)}
              </ul>
            </div>
            <div>
              <h3 className="font-bold text-brand-ink mb-1">Application Procedure</h3>
              <p className="text-brand-muted">{selected.application_procedure}</p>
            </div>
            <div className="pt-3 border-t border-amber-100 flex flex-wrap justify-between gap-2">
              {selected.official_url && (
                <a href={selected.official_url} target="_blank" rel="noreferrer" className="btn-secondary text-xs">
                  Official Portal <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              <Link to="/citizen/apply" className="btn-primary text-xs">
                Proceed to Apply via Citizen Portal <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        )}
      </Modal>
      <PublicFooter />
    </div>
  )
}

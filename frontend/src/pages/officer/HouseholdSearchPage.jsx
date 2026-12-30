import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Search,
  Home,
  FileText,
  BrainCircuit,
  FileSearch,
  Edit3,
  Save,
  CheckCircle2,
  X,
} from 'lucide-react'
import { api, formatINR } from '../../services/api'
import { Alert, LoadingState, PageHeader, StatusBadge, VulnerabilityBar } from '../../components/UI'

export function HouseholdSearchPage() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [editForm, setEditForm] = useState({ annual_income: '', monthly_medical_expenses: '', dependents_count: '', housing_condition: 'semi_pucca', reason: '' })
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const runSearch = (q = query) => {
    setLoading(true)
    setErr('')
    const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '?limit=25'
    api
      .get(`/households/search${qs}`)
      .then((res) => {
        const list = res.data.households || []
        setResults(list)
        if (list.length > 0 && (!selected || !list.some((x) => x.id === selected.id))) {
          setSelected(list[0])
        } else if (selected) {
          const updated = list.find((x) => x.id === selected.id)
          if (updated) setSelected(updated)
        }
      })
      .catch(() => setErr('Could not load household records.'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    runSearch('')
  }, [])

  const openEdit = () => {
    if (!selected) return
    setEditForm({
      annual_income: selected.annual_income ?? 0,
      monthly_medical_expenses: selected.monthly_medical_expenses ?? 0,
      dependents_count: selected.dependents_count ?? 0,
      housing_condition: selected.housing_condition || 'semi_pucca',
      reason: '',
    })
    setEditing(true)
    setMsg('')
    setErr('')
  }

  const saveAndRecalculate = async (e) => {
    e.preventDefault()
    if (!selected) return
    setSaving(true)
    setErr('')
    setMsg('')
    try {
      const res = await api.patch(`/households/${selected.id}/update-assessment-inputs`, {
        annual_income: Number(editForm.annual_income),
        monthly_medical_expenses: Number(editForm.monthly_medical_expenses),
        dependents_count: Number(editForm.dependents_count),
        housing_condition: editForm.housing_condition,
        reason: editForm.reason.trim() || 'Officer updated household details and recalculated NAYANA score.',
      })
      setSelected(res.data)
      setResults((prev) => prev.map((r) => (r.id === res.data.id ? res.data : r)))
      setEditing(false)
      setMsg(
        `Household ${res.data.family_code} updated! NAYANA score recalculated to ${res.data.latest_assessment?.total_score?.toFixed(1)}/100 (${res.data.latest_assessment?.priority_tier}). Priority & Audit Log refreshed.`
      )
    } catch (error) {
      setErr(error.response?.data?.detail || 'Could not update household details.')
    } finally {
      setSaving(false)
    }
  }

  const assess = selected?.latest_assessment

  return (
    <div className="space-y-5">
      <PageHeader
        title="Household Search & Details"
        subtitle="Search by Household ID, Applicant Name, Application ID, or Registered Mobile Number to inspect full history and update assessments."
      />

      {/* Prominent Search Bar */}
      <div className="rounded-2xl border border-violet-200 bg-white p-4 shadow-sm flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-violet-500 absolute left-3.5 top-3" />
          <input
            type="text"
            className="input-field pl-10 py-2.5 text-sm border-violet-200 focus:border-violet-600 focus:ring-violet-200"
            placeholder="Search Household ID (WG-FAM-0001), Applicant Name, Application ID (WG-APP-00001), or Mobile..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && runSearch(query)}
          />
        </div>
        <button
          type="button"
          onClick={() => runSearch(query)}
          className="rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold px-5 py-2.5 text-sm shadow-sm transition shrink-0"
        >
          Search Households
        </button>
      </div>

      {msg && <Alert type="success">{msg}</Alert>}
      {err && <Alert type="error">{err}</Alert>}

      {loading ? (
        <LoadingState message="Searching West Godavari household registry..." />
      ) : (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          {/* Left List */}
          <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
            <div className="px-4 py-3 border-b border-slate-100 bg-violet-50/70 text-xs font-bold text-violet-900">
              Matching Households ({results.length})
            </div>
            <div className="max-h-[680px] overflow-y-auto divide-y divide-slate-100">
              {results.length === 0 ? (
                <p className="p-5 text-center text-xs text-slate-500">No households matched your search.</p>
              ) : (
                results.map((h) => {
                  const active = selected?.id === h.id
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => { setSelected(h); setEditing(false); setMsg('') }}
                      className={`w-full text-left px-4 py-3 transition text-xs ${
                        active ? 'bg-violet-100/80 border-l-4 border-l-violet-600' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-violet-800">{h.family_code}</span>
                        <StatusBadge status={h.latest_assessment?.priority_tier || 'Unassessed'} />
                      </div>
                      <p className="font-bold text-slate-900 mt-1">{h.head_name}</p>
                      <p className="text-slate-500 text-[11px]">{h.mandal} • {h.village_or_town} • {h.applications?.length || 0} app(s)</p>
                    </button>
                  )
                })
              )}
            </div>
          </div>

          {/* Right Detailed Profile */}
          <div className="lg:col-span-8 space-y-4">
            {!selected ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
                Select a household from the left list to view complete details.
              </div>
            ) : (
              <>
                {/* Profile Header */}
                <div className="rounded-2xl bg-gradient-to-r from-violet-700 to-indigo-700 text-white p-5 shadow-md flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-mono text-violet-200">{selected.family_code} &bull; Person ID: {selected.person_id}</p>
                    <h2 className="text-xl font-extrabold mt-0.5">{selected.head_name}</h2>
                    <p className="text-xs text-violet-100">{selected.village_or_town}, {selected.mandal} Mandal, West Godavari ({selected.pincode})</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={openEdit} className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 border border-white/25 hover:bg-white/25 px-3 py-2 text-xs font-bold text-white">
                      <Edit3 className="h-3.5 w-3.5" /> Update &amp; Recalculate
                    </button>
                    <Link to="/officer/document-verification" className="inline-flex items-center gap-1.5 rounded-xl bg-white text-violet-900 hover:bg-violet-50 px-3 py-2 text-xs font-bold">
                      <FileSearch className="h-3.5 w-3.5" /> Verify Documents
                    </Link>
                  </div>
                </div>

                {/* Inline Update & Recalculate Form (proves live Section 16 data flow!) */}
                {editing && (
                  <form onSubmit={saveAndRecalculate} className="rounded-2xl border-2 border-violet-300 bg-violet-50/70 p-4 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-violet-950">Update Household Inputs — Automatically Recalculates NAYANA Score &amp; Priority</p>
                      <button type="button" onClick={() => setEditing(false)} className="text-slate-500 hover:text-slate-900"><X className="h-4 w-4" /></button>
                    </div>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="label-text text-[10px]">Annual Income (INR)</label>
                        <input type="number" min="0" required className="input-field py-1.5 text-xs" value={editForm.annual_income} onChange={(e) => setEditForm({ ...editForm, annual_income: e.target.value })} />
                      </div>
                      <div>
                        <label className="label-text text-[10px]">Monthly Medical Exp.</label>
                        <input type="number" min="0" required className="input-field py-1.5 text-xs" value={editForm.monthly_medical_expenses} onChange={(e) => setEditForm({ ...editForm, monthly_medical_expenses: e.target.value })} />
                      </div>
                      <div>
                        <label className="label-text text-[10px]">Dependents Count</label>
                        <input type="number" min="0" required className="input-field py-1.5 text-xs" value={editForm.dependents_count} onChange={(e) => setEditForm({ ...editForm, dependents_count: e.target.value })} />
                      </div>
                      <div>
                        <label className="label-text text-[10px]">Housing Condition</label>
                        <select className="input-field py-1.5 text-xs" value={editForm.housing_condition} onChange={(e) => setEditForm({ ...editForm, housing_condition: e.target.value })}>
                          <option value="homeless">Homeless</option>
                          <option value="kutcha">Kutcha</option>
                          <option value="semi_pucca">Semi-Pucca</option>
                          <option value="pucca_rented">Pucca (Rented)</option>
                          <option value="pucca_owned">Pucca (Owned)</option>
                        </select>
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input type="text" className="input-field py-1.5 text-xs flex-1" placeholder="Audit reason for updating household details..." value={editForm.reason} onChange={(e) => setEditForm({ ...editForm, reason: e.target.value })} />
                      <button type="submit" disabled={saving} className="rounded-lg bg-violet-600 hover:bg-violet-700 text-white px-4 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 shrink-0">
                        <Save className="h-3.5 w-3.5" /> {saving ? 'Recalculating...' : 'Save & Recalculate'}
                      </button>
                    </div>
                  </form>
                )}

                {/* A & B: Basic + Household Socioeconomic Information */}
                <div className="grid sm:grid-cols-2 gap-4 text-xs">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1.5 shadow-sm">
                    <h3 className="font-bold text-violet-900 flex items-center gap-1.5 mb-2"><Home className="h-4 w-4 text-violet-600" /> Basic Information</h3>
                    <p><strong>Household ID:</strong> <span className="font-mono">{selected.family_code}</span></p>
                    <p><strong>Mobile:</strong> {selected.mobile_number || '—'}</p>
                    <p><strong>District / Mandal:</strong> {selected.district} / {selected.mandal}</p>
                    <p><strong>Village / Town:</strong> {selected.village_or_town}</p>
                    <p><strong>Household Size:</strong> {selected.family_size} member(s) ({selected.members?.length || 0} saved)</p>
                    <p><strong>Ration Card:</strong> {selected.has_ration_card ? `${(selected.ration_card_type || '').toUpperCase()} (${selected.ration_card_number || '—'})` : 'Not provided'}</p>
                    <p><strong>Verification Status:</strong> <StatusBadge status={selected.verification_status} /></p>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1.5 shadow-sm">
                    <h3 className="font-bold text-violet-900 flex items-center gap-1.5 mb-2"><CheckCircle2 className="h-4 w-4 text-violet-600" /> Household Circumstances</h3>
                    <p><strong>Annual Income:</strong> {formatINR(selected.annual_income)}</p>
                    <p><strong>Monthly Medical Exp.:</strong> {formatINR(selected.monthly_medical_expenses)}</p>
                    <p><strong>Dependents:</strong> {selected.dependents_count} ({selected.earning_members} earner(s))</p>
                    <p><strong>Employment Status:</strong> {(selected.employment_status || '').toLowerCase() !== 'unemployed' && Number(selected.earning_members || 0) > 0 ? 'Employed' : 'Unemployed'} <span className="text-[10px] text-slate-500">(Applicant-Declared)</span></p>
                    <p><strong>Disability (PwBD):</strong> {selected.has_disability ? `Yes (${selected.pwd_details?.length || 1} member)` : 'No'}</p>
                    <p><strong>Housing Condition:</strong> <span className="capitalize">{(selected.housing_condition || '').replaceAll('_', ' ')}</span></p>
                    <p><strong>Existing Benefits:</strong> {(selected.existing_benefits || []).length > 0 ? selected.existing_benefits.join(', ') : 'None reported'}</p>
                  </div>
                </div>

                {/* C: Vulnerability Information (8 Equal Factors = 12.5% each) */}
                {assess && (
                  <div className="rounded-2xl border border-violet-200 bg-white p-5 shadow-sm space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                          <BrainCircuit className="h-4 w-4 text-violet-600" /> NAYANA AI Vulnerability Assessment
                        </h3>
                        <p className="text-[11px] text-slate-500">Average of 8 equally weighted factors (12.5% each).</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-2xl font-extrabold text-violet-700">{assess.total_score.toFixed(1)}/100</span>
                        <StatusBadge status={assess.priority_tier} />
                      </div>
                    </div>
                    <p className="text-slate-700 bg-violet-50 border border-violet-100 rounded-xl p-3">{assess.explanation_summary}</p>
                    <div className="grid sm:grid-cols-2 gap-2.5">
                      {(assess.factors || []).map((f) => (
                        <div key={f.factor_key} className="rounded-lg border border-slate-200 p-2.5">
                          <div className="flex justify-between font-semibold mb-1">
                            <span>{f.factor_label}</span>
                            <span className="text-violet-700">{f.normalized_score.toFixed(0)}/100 ({(f.weight * 100).toFixed(1)}%)</span>
                          </div>
                          <VulnerabilityBar score={f.normalized_score} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* D: Application & Allocation History */}
                <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
                  <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                    <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5"><FileText className="h-4 w-4 text-violet-600" /> Application &amp; Allocation History ({selected.applications?.length || 0})</h3>
                    <div className="flex gap-2">
                      <Link to="/officer/applicants" className="text-[11px] font-bold text-violet-700 hover:underline">Review Application →</Link>
                      <Link to="/officer/subsidies" className="text-[11px] font-bold text-violet-700 hover:underline">Track Payments →</Link>
                    </div>
                  </div>
                  <div className="table-scroll">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-violet-50 text-violet-950 uppercase">
                        <tr>
                          <th className="px-3.5 py-2.5">App ID</th>
                          <th className="px-3.5 py-2.5">Scheme</th>
                          <th className="px-3.5 py-2.5">Requested</th>
                          <th className="px-3.5 py-2.5">Recommended</th>
                          <th className="px-3.5 py-2.5">Approved</th>
                          <th className="px-3.5 py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(selected.applications || []).map((a) => (
                          <tr key={a.id}>
                            <td className="px-3.5 py-2 font-mono font-semibold">{a.application_code}</td>
                            <td className="px-3.5 py-2">{a.scheme_name}</td>
                            <td className="px-3.5 py-2">{formatINR(a.requested_amount)}</td>
                            <td className="px-3.5 py-2 text-violet-700 font-semibold">{formatINR(a.recommended_allocation_amount || 0)}</td>
                            <td className="px-3.5 py-2 text-emerald-700 font-bold">{a.approved_amount ? formatINR(a.approved_amount) : '—'}</td>
                            <td className="px-3.5 py-2"><StatusBadge status={a.status} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* E: Uploaded Documents */}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm text-xs">
                  <h3 className="font-bold text-slate-900 mb-2">Uploaded Documents ({selected.documents?.length || 0})</h3>
                  {(selected.documents || []).length === 0 ? (
                    <p className="text-slate-500">No documents uploaded for this household yet.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {selected.documents.map((d) => (
                        <div key={d.id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                          <span className="font-medium truncate">{d.original_filename} <span className="text-slate-500 capitalize">({d.doc_type.replaceAll('_', ' ')})</span></span>
                          <StatusBadge status={d.verification_status} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

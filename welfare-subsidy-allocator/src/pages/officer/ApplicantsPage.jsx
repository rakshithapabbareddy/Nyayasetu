import { useEffect, useState } from 'react'
import { Search, Eye, ShieldCheck, Download, Building2, FileText } from 'lucide-react'
import { api, formatINR } from '../../services/api'
import { Alert, LoadingState, Modal, PageHeader, StatusBadge, VulnerabilityBar } from '../../components/UI'

export function ApplicantsPage() {
  const [rows, setRows] = useState([])
  const [mandals, setMandals] = useState([])
  const [schemes, setSchemes] = useState([])
  const [search, setSearch] = useState('')
  const [mandal, setMandal] = useState('ALL')
  const [priority, setPriority] = useState('ALL')
  const [verification, setVerification] = useState('ALL')
  const [schemeId, setSchemeId] = useState('ALL')
  const [loading, setLoading] = useState(true)

  const [detail, setDetail] = useState(null)
  const [verResult, setVerResult] = useState('verified')
  const [remarks, setRemarks] = useState('')
  const [mismatchText, setMismatchText] = useState('')
  const [approvedAmt, setApprovedAmt] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    api.get('/locations/west-godavari').then((r) => setMandals(r.data.mandals || [])).catch(() => {})
    api.get('/schemes').then((r) => setSchemes(r.data || [])).catch(() => {})
  }, [])

  const load = () => {
    setLoading(true)
    const p = new URLSearchParams()
    if (search.trim()) p.set('search', search.trim())
    if (mandal !== 'ALL') p.set('mandal', mandal)
    if (priority !== 'ALL') p.set('priority', priority)
    if (verification !== 'ALL') p.set('verification', verification)
    if (schemeId !== 'ALL') p.set('scheme_id', schemeId)
    api.get(`/applicants?${p.toString()}`).then((r) => setRows(r.data)).finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [mandal, priority, verification, schemeId])

  const openDetail = async (appId) => {
    setErr('')
    const res = await api.get(`/applications/${appId}`)
    setDetail(res.data)
    setVerResult(res.data.verification_result || 'pending')
    setRemarks(res.data.officer_remarks || '')
    setMismatchText((res.data.mismatch_reasons || []).join('; '))
    setApprovedAmt(res.data.approved_amount !== null && res.data.approved_amount !== undefined ? String(res.data.approved_amount) : '')
  }

  const verifyApp = async (e) => {
    e.preventDefault()
    setErr('')
    try {
      await api.put(`/applications/${detail.id}/verify`, {
        verification_result: verResult,
        officer_remarks: remarks,
        mismatch_reasons: verResult === 'mismatch' && mismatchText.trim() ? [mismatchText.trim()] : [],
        approved_amount: approvedAmt !== '' ? Number(approvedAmt) : null,
      })
      setMsg(`Application ${detail.application_code} updated to ${verResult.toUpperCase()}.`)
      setDetail(null)
      load()
    } catch (error) {
      setErr(error.response?.data?.detail || 'Verification failed.')
    }
  }

  const verifyDoc = async (docId, status) => {
    const reason = status === 'mismatch' ? window.prompt('Enter mismatch reason for the citizen:') : null
    if (status === 'mismatch' && !reason) return
    await api.put(`/documents/${docId}/verify`, { verification_status: status, mismatch_reason: reason })
    openDetail(detail.id)
  }

  const downloadDoc = async (doc) => {
    const res = await api.get(`/documents/${doc.id}/download`, { responseType: 'blob' })
    const url = URL.createObjectURL(new Blob([res.data], { type: doc.mime_type }))
    const a = document.createElement('a')
    a.href = url
    a.download = doc.original_filename
    a.click()
    URL.revokeObjectURL(url)
  }

  const fam = detail?.family
  const assess = detail?.assessment

  return (
    <div>
      <PageHeader
        title="Priority List & Officer Verification Console"
        subtitle="West Godavari District — AI ranks multidimensional vulnerability; ONLY authorized officers verify documents & decide allocations."
      />

      {msg && <Alert type="success" className="mb-4">{msg}</Alert>}

      <div className="card p-4 mb-5 flex flex-wrap gap-3 items-end">
        <div className="flex-1 min-w-[200px]">
          <label className="label-text" htmlFor="p-search">Search</label>
          <div className="relative">
            <Search className="h-4 w-4 text-amber-600 absolute left-3 top-3" />
            <input id="p-search" className="input-field pl-9 py-2 text-xs" placeholder="Name, Family ID, Ration Card, Mandal..." value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} />
          </div>
        </div>
        <div>
          <label className="label-text" htmlFor="p-prio">Priority</label>
          <select id="p-prio" className="input-field py-2 text-xs w-36" value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="ALL">All Priorities</option>
            <option value="High Priority">High Priority</option>
            <option value="Medium Priority">Medium Priority</option>
            <option value="Low Priority">Low Priority</option>
          </select>
        </div>
        <div>
          <label className="label-text" htmlFor="p-mnd">Mandal</label>
          <select id="p-mnd" className="input-field py-2 text-xs w-40" value={mandal} onChange={(e) => setMandal(e.target.value)}>
            <option value="ALL">All Mandals</option>
            {mandals.map((m) => <option key={m.mandal} value={m.mandal}>{m.mandal}</option>)}
          </select>
        </div>
        <div>
          <label className="label-text" htmlFor="p-ver">Verification</label>
          <select id="p-ver" className="input-field py-2 text-xs w-36" value={verification} onChange={(e) => setVerification(e.target.value)}>
            <option value="ALL">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="verified">Verified</option>
            <option value="mismatch">Mismatch</option>
          </select>
        </div>
        <div>
          <label className="label-text" htmlFor="p-sch">Scheme</label>
          <select id="p-sch" className="input-field py-2 text-xs w-44" value={schemeId} onChange={(e) => setSchemeId(e.target.value)}>
            <option value="ALL">All Schemes</option>
            {schemes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <button type="button" onClick={load} className="btn-primary py-2 text-xs">Apply Filters</button>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <LoadingState message="Loading West Godavari priority queue..." />
        ) : (
          <div className="table-scroll">
            <table className="w-full text-left text-xs">
              <thead className="bg-brand-peach text-brand-ink uppercase tracking-wide border-b border-amber-200">
                <tr>
                  <th className="px-3 py-3">Family ID</th>
                  <th className="px-3 py-3">Applicant</th>
                  <th className="px-3 py-3">Mandal / Village</th>
                  <th className="px-3 py-3">Scheme</th>
                  <th className="px-3 py-3">Income / Card</th>
                  <th className="px-3 py-3">NAYANA Score</th>
                  <th className="px-3 py-3">Priority</th>
                  <th className="px-3 py-3">Govt. Status</th>
                  <th className="px-3 py-3 text-right">Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-amber-100">
                {rows.map((r) => (
                  <tr key={r.application_id} className="hover:bg-brand-cream">
                    <td className="px-3 py-2.5 font-mono font-semibold text-amber-800">{r.family_code}</td>
                    <td className="px-3 py-2.5 font-semibold text-brand-ink">
                      {r.applicant_name}
                      {r.has_disability && <span className="ml-1.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] text-indigo-700 font-bold">PwBD</span>}
                      {r.has_medical_condition && <span className="ml-1 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] text-rose-700 font-bold">MED</span>}
                    </td>
                    <td className="px-3 py-2.5">{r.mandal}, <span className="text-brand-muted">{r.village_or_town}</span></td>
                    <td className="px-3 py-2.5 max-w-[150px] truncate">{r.scheme_name}</td>
                    <td className="px-3 py-2.5">{formatINR(r.household_income)} <span className="text-brand-muted capitalize">({r.ration_card_type})</span></td>
                    <td className="px-3 py-2.5"><VulnerabilityBar score={r.vulnerability_score} /></td>
                    <td className="px-3 py-2.5"><StatusBadge status={r.priority_tier} /></td>
                    <td className="px-3 py-2.5"><StatusBadge status={r.verification_result} /></td>
                    <td className="px-3 py-2.5 text-right">
                      <button type="button" onClick={() => openDetail(r.application_id)} className="btn-secondary text-[11px] py-1 px-2.5">
                        <Eye className="h-3.5 w-3.5" /> Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={!!detail} onClose={() => setDetail(null)} title={`Application Verification — ${detail?.application_code}`} maxWidth="max-w-4xl">
        {detail && fam && (
          <div className="space-y-5 text-xs">
            {err && <Alert type="error">{err}</Alert>}

            <div className="grid sm:grid-cols-3 gap-3 bg-brand-cream border border-amber-200 rounded-xl p-4">
              <div><strong className="text-amber-800 block">Family &amp; Location</strong>{fam.head_name} ({fam.family_code})<br />{fam.village_or_town}, {fam.mandal}, West Godavari ({fam.pincode})</div>
              <div><strong className="text-amber-800 block">Financial &amp; Burden</strong>Income: {formatINR(fam.annual_income)}/yr<br />{fam.earning_members} earner(s), {fam.dependents_count} dep. {fam.single_earner ? '(Single earner)' : ''}</div>
              <div><strong className="text-amber-800 block">Ration / Income Cert</strong>{fam.has_ration_card ? `${fam.ration_card_type.toUpperCase()} Card: ${fam.ration_card_number}` : `No card • Inc. Cert: ${fam.income_certificate_number || '—'}`}</div>
            </div>

            {fam.pwd_details?.length > 0 && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5">
                <p className="font-bold text-indigo-900 mb-1.5">PwBD &amp; UDID Details</p>
                {fam.pwd_details.map((p) => (
                  <p key={p.id}>• <strong>{p.member_name}</strong> — {p.disability_category} ({p.specific_disability_type}) • {p.disability_percentage}% • UDID: <span className="font-mono">{p.udid_number}</span></p>
                ))}
              </div>
            )}

            {fam.medical_conditions?.length > 0 && (
              <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3.5 space-y-1">
                <p className="font-bold text-rose-900 flex items-center gap-1.5"><Building2 className="h-4 w-4" /> Medical Vulnerability &amp; Hospital Check</p>
                {fam.medical_conditions.map((mc) => (
                  <p key={mc.id}>
                    • <strong>{mc.member_name}</strong>: {mc.condition_name} ({formatINR(mc.monthly_expense)}/mo) — {mc.hospital_name}{' '}
                    <span className={mc.is_authorized_govt_hospital ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                      [{mc.is_authorized_govt_hospital ? 'In WG Govt. Hospital Directory' : 'Not in directory — verify manually'}]
                    </span>
                  </p>
                ))}
              </div>
            )}

            {fam.documents?.length > 0 && (
              <div className="space-y-2">
                <p className="font-bold text-brand-ink flex items-center gap-1.5"><FileText className="h-4 w-4 text-amber-600" /> Uploaded Supporting Documents</p>
                {fam.documents.map((d) => (
                  <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 p-3">
                    <div>
                      <p className="font-semibold text-brand-ink">{d.original_filename} <span className="text-brand-muted capitalize">({d.doc_type.replaceAll('_', ' ')})</span></p>
                      <p className="text-brand-muted">#{d.doc_number || 'No number'} {d.mismatch_reason ? `• Mismatch: ${d.mismatch_reason}` : ''}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <StatusBadge status={d.verification_status} />
                      <button type="button" onClick={() => downloadDoc(d)} className="btn-secondary text-[11px] py-1 px-2"><Download className="h-3.5 w-3.5" /></button>
                      <button type="button" onClick={() => verifyDoc(d.id, 'verified')} className="rounded-lg bg-emerald-600 text-white px-2 py-1 text-[11px] font-semibold">Verify</button>
                      <button type="button" onClick={() => verifyDoc(d.id, 'mismatch')} className="rounded-lg bg-rose-600 text-white px-2 py-1 text-[11px] font-semibold">Mismatch</button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {assess && (
              <div className="rounded-xl bg-brand-peach/50 border border-amber-300 p-4">
                <div className="flex justify-between items-center mb-1.5">
                  <strong className="text-brand-ink">AI Vulnerability Recommendation (Separate from Officer Decision)</strong>
                  <StatusBadge status={assess.priority_tier} />
                </div>
                <p className="text-brand-ink"><strong>{assess.total_score.toFixed(1)}/100</strong> — {assess.explanation_summary}</p>
              </div>
            )}

            <form onSubmit={verifyApp} className="border-t border-amber-200 pt-4 space-y-3">
              <h3 className="text-sm font-bold text-brand-ink flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-amber-600" /> Authorized Officer Verification &amp; Final Decision</h3>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="label-text" htmlFor="ov-res">Government Verification Result</label>
                  <select id="ov-res" className="input-field py-2" value={verResult} onChange={(e) => setVerResult(e.target.value)}>
                    <option value="pending">Pending</option>
                    <option value="verified">Verified</option>
                    <option value="mismatch">Mismatch</option>
                  </select>
                </div>
                <div>
                  <label className="label-text" htmlFor="ov-amt">Approved Allocation Amount (INR, optional)</label>
                  <input id="ov-amt" type="number" min="0" className="input-field py-2" placeholder="Officer-decided final amount" value={approvedAmt} onChange={(e) => setApprovedAmt(e.target.value)} />
                </div>
              </div>
              {verResult === 'mismatch' && (
                <div><label className="label-text" htmlFor="ov-mm">Mismatch Reason (shown to citizen)</label><input id="ov-mm" className="input-field py-2" value={mismatchText} onChange={(e) => setMismatchText(e.target.value)} placeholder="Explain what document/field needs correction..." /></div>
              )}
              <div><label className="label-text" htmlFor="ov-rem">Officer Verification Remarks</label><textarea id="ov-rem" rows={2} className="input-field" value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Record official verification remarks..." /></div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setDetail(null)} className="btn-secondary text-xs">Cancel</button>
                <button type="submit" className="btn-primary text-xs">Save Official Decision</button>
              </div>
            </form>
          </div>
        )}
      </Modal>
    </div>
  )
}

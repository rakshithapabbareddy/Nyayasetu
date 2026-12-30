import { useEffect, useState } from 'react'
import { FileCheck2, ShieldAlert, CheckCircle2, XCircle, Clock } from 'lucide-react'
import { api, formatINR } from '../../services/api'
import { Alert, LoadingState, PageHeader, StatusBadge } from '../../components/UI'

export function EligibilityPage() {
  const [schemes, setSchemes] = useState([])
  const [households, setHouseholds] = useState([])
  const [selectedFamilyId, setSelectedFamilyId] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([api.get('/schemes'), api.get('/households/search?limit=60')])
      .then(([s, h]) => {
        setSchemes(s.data || [])
        const hList = h.data?.households || []
        setHouseholds(hList)
        if (hList.length > 0) setSelectedFamilyId(String(hList[0].id))
      })
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <LoadingState message="Loading scheme rules & eligibility checker..." />

  const chosenFamily = households.find((h) => String(h.id) === String(selectedFamilyId))

  const checkSchemeForHousehold = (scheme, fam) => {
    if (!fam) return { status: 'Requires Additional Information', reason: 'Select a household above to evaluate.' }
    const reasons = []
    if (scheme.max_income_limit && fam.annual_income === null) {
      return { status: 'Requires Additional Information', reason: 'Annual household income is missing.' }
    }
    if (scheme.max_income_limit && Number(fam.annual_income) > Number(scheme.max_income_limit)) {
      reasons.push(`Income ${formatINR(fam.annual_income)} exceeds limit ${formatINR(scheme.max_income_limit)}.`)
    }
    if (scheme.requires_disability && !fam.has_disability) {
      reasons.push('Requires documented benchmark disability (PwBD).')
    }
    if (scheme.requires_medical_need && Number(fam.annual_medical_expenses || 0) < Number(scheme.min_medical_expense || 0)) {
      reasons.push(`Annual medical expenses below threshold (${formatINR(scheme.min_medical_expense)}).`)
    }
    if (scheme.allowed_housing?.length > 0 && !scheme.allowed_housing.includes(fam.housing_condition)) {
      reasons.push(`Housing type (${fam.housing_condition}) outside scheme criteria.`)
    }
    if (reasons.length > 0) return { status: 'Not Eligible', reason: reasons.join(' ') }
    if (!fam.documents_verified) {
      return { status: 'Requires Additional Information', reason: 'Meets rule criteria, but supporting documents await official verification.' }
    }
    return { status: 'Eligible', reason: 'Satisfies scheme rules and supporting documents are verified.' }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Scheme Rules & Eligibility"
        subtitle="Check household eligibility against transparent demonstration & official scheme rules (separate from NAYANA score)."
      />

      <Alert type="info" className="text-xs">
        <ShieldAlert className="h-4 w-4 inline mr-1" />
        <strong>Policy Safeguard:</strong> AI vulnerability scores never independently reject an applicant. Demonstration parameters are clearly labelled and configurable by authorized officers.
      </Alert>

      {/* Interactive Household Eligibility Checker */}
      <div className="rounded-2xl border border-violet-200 bg-white p-5 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-violet-950">Interactive Household Eligibility Checker</h2>
            <p className="text-xs text-slate-500">Select any household to check scheme-by-scheme eligibility instantly.</p>
          </div>
          <select
            aria-label="Select household to check eligibility"
            className="input-field py-2 text-xs sm:w-80 border-violet-200"
            value={selectedFamilyId}
            onChange={(e) => setSelectedFamilyId(e.target.value)}
          >
            {households.map((h) => (
              <option key={h.id} value={h.id}>
                {h.family_code} — {h.head_name} ({formatINR(h.annual_income)}/yr)
              </option>
            ))}
          </select>
        </div>

        {chosenFamily && (
          <div className="rounded-xl bg-violet-50 border border-violet-100 p-3 text-xs flex flex-wrap gap-4">
            <span><strong>Household:</strong> {chosenFamily.family_code} ({chosenFamily.head_name})</span>
            <span><strong>Income:</strong> {formatINR(chosenFamily.annual_income)}</span>
            <span><strong>PwBD:</strong> {chosenFamily.has_disability ? 'Yes' : 'No'}</span>
            <span><strong>Medical:</strong> {formatINR(chosenFamily.monthly_medical_expenses)}/mo</span>
            <span><strong>Verified:</strong> {chosenFamily.documents_verified ? 'Yes' : 'Pending'}</span>
          </div>
        )}
      </div>

      {/* Scheme Cards */}
      <div className="grid md:grid-cols-2 gap-4">
        {schemes.map((s) => {
          const evalRes = checkSchemeForHousehold(s, chosenFamily)
          const badgeCls =
            evalRes.status === 'Eligible'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : evalRes.status === 'Not Eligible'
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
          const IconStatus = evalRes.status === 'Eligible' ? CheckCircle2 : (evalRes.status === 'Not Eligible' ? XCircle : Clock)
          return (
            <div key={s.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <FileCheck2 className="h-5 w-5 text-violet-600 shrink-0" />
                    <h3 className="text-sm font-bold text-slate-900">{s.name}</h3>
                  </div>
                  <StatusBadge status={s.is_active ? 'Active' : 'Closed'} />
                </div>
                <p className="text-xs text-slate-600 mb-3">{s.description}</p>
                <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <p><strong>Income Limit:</strong> {s.max_income_limit ? formatINR(s.max_income_limit) : 'No limit'}</p>
                  <p><strong>Grant Band:</strong> {formatINR(s.min_assistance)} – {formatINR(s.max_assistance)}</p>
                  <p><strong>Medical Req.:</strong> {s.requires_medical_need ? formatINR(s.min_medical_expense) : 'No'}</p>
                  <p><strong>Disability Req.:</strong> {s.requires_disability ? 'Required' : 'No'}</p>
                </div>
              </div>

              <div className={`rounded-xl border px-3 py-2 text-[11px] flex items-start gap-2 ${badgeCls}`}>
                <IconStatus className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">{evalRes.status}</p>
                  <p className="opacity-90">{evalRes.reason}</p>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

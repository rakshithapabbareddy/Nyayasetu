import { useEffect, useState } from 'react'
import { FileCheck2, ShieldAlert } from 'lucide-react'
import { api, formatINR } from '../../services/api'
import { Alert, LoadingState, PageHeader, StatusBadge } from '../../components/UI'

export function EligibilityPage() {
  const [schemes, setSchemes] = useState([])
  const [apps, setApps] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([api.get('/schemes'), api.get('/applicants')])
      .then(([s, a]) => {
        setSchemes(s.data)
        setApps(a.data)
      })
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <LoadingState message="Loading scheme eligibility rules..." />

  const eligibleCount = apps.filter((a) => a.eligibility_status === 'eligible').length
  const ineligibleCount = apps.filter((a) => a.eligibility_status === 'ineligible').length
  const pendingCount = apps.filter((a) => a.eligibility_status === 'pending_verification').length

  return (
    <div>
      <PageHeader
        title="Scheme Eligibility Management"
        subtitle="Statutory scheme criteria are strictly separated from NAYANA AI vulnerability scoring."
      />

      <Alert type="info" className="mb-5 text-xs">
        <ShieldAlert className="h-4 w-4 inline mr-1" />
        <strong>Policy Safeguard:</strong> An AI vulnerability score never independently rejects an applicant. Current queue: <strong>{eligibleCount}</strong> Eligible &bull; <strong>{pendingCount}</strong> Pending Verification &bull; <strong>{ineligibleCount}</strong> Ineligible (rule-based).
      </Alert>

      <div className="grid md:grid-cols-2 gap-5">
        {schemes.map((s) => (
          <div key={s.id} className="card p-6">
            <div className="flex items-start justify-between gap-3 mb-2">
              <div className="flex items-center gap-2">
                <FileCheck2 className="h-5 w-5 text-tealx-600" />
                <h2 className="text-base font-bold text-navy-900">{s.name}</h2>
              </div>
              <StatusBadge status={s.is_active ? 'Active' : 'Closed'} />
            </div>
            <p className="text-xs text-slate-600 mb-4">{s.description}</p>
            <div className="grid grid-cols-2 gap-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg p-3.5">
              <p><strong>Scheme Code:</strong> <span className="font-mono">{s.code}</span></p>
              <p><strong>Category:</strong> {s.category}</p>
              <p><strong>Income Ceiling:</strong> {s.max_income_limit ? formatINR(s.max_income_limit) : 'No limit'}</p>
              <p><strong>Doc Verification:</strong> {s.requires_document_verification ? 'Mandatory' : 'Optional'}</p>
              <p><strong>Medical Min:</strong> {s.requires_medical_need ? formatINR(s.min_medical_expense) : 'Not required'}</p>
              <p><strong>Disability Req.:</strong> {s.requires_disability ? 'Required' : 'No'}</p>
              <p><strong>Min Grant:</strong> {formatINR(s.min_assistance)}</p>
              <p><strong>Max Grant:</strong> {formatINR(s.max_assistance)}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

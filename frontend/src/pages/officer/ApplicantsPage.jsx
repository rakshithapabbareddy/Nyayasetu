import { useEffect, useState } from 'react'
import {
  Search,
  Eye,
  ShieldCheck,
  Download,
  Building2,
  FileText,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
} from 'lucide-react'
import { api, formatINR } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { Alert, LoadingState, Modal, PageHeader, StatusBadge, VulnerabilityBar } from '../../components/UI'

function CompareBadge({ status }) {
  if (status === 'Match' || status === 'Matched') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
        <CheckCircle2 className="h-3 w-3" /> Match
      </span>
    )
  }
  if (status === 'Mismatch') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-700">
        <XCircle className="h-3 w-3" /> Mismatch
      </span>
    )
  }
  if (status === 'Government Record Not Available' || status === 'Not Available') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
        Government Record Not Available
      </span>
    )
  }
  if (status === 'Not Applicable') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
        Not Applicable
      </span>
    )
  }
  if (status === 'Not Required') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
        Not Required
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-800">
      <Clock className="h-3 w-3" /> Requires Officer Review
    </span>
  )
}

export function ApplicantsPage() {
  const { user } = useAuth()
  const [rows, setRows] = useState([])
  const [mandals, setMandals] = useState([])
  const [schemes, setSchemes] = useState([])
  const [sharedOpt, setSharedOpt] = useState(null)
  const [latestOptAllocMap, setLatestOptAllocMap] = useState({})

  const [search, setSearch] = useState('')
  const [mandal, setMandal] = useState('ALL')
  const [priority, setPriority] = useState('ALL')
  const [verification, setVerification] = useState('ALL')
  const [schemeId, setSchemeId] = useState('ALL')
  const [loading, setLoading] = useState(true)

  const [detail, setDetail] = useState(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailErr, setDetailErr] = useState('')
  const [medDemoLookup, setMedDemoLookup] = useState(null)
  const [verResult, setVerResult] = useState('pending')
  const [remarks, setRemarks] = useState('')
  const [mismatchText, setMismatchText] = useState('')
  const [approvedAmt, setApprovedAmt] = useState('')
  const [savedSummary, setSavedSummary] = useState(null)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    api.get('/locations/west-godavari').then((r) => setMandals(r.data.mandals || [])).catch(() => {})
    api.get('/schemes').then((r) => setSchemes(r.data || [])).catch(() => {})
    api.get('/optimization/shared-inputs?district=West%20Godavari').then((r) => setSharedOpt(r.data)).catch(() => {})
    api.get('/optimization/runs?method=ortools').then((r) => {
      if (r.data?.length > 0) {
        api.get(`/optimization/runs/${r.data[0].id}`).then((d) => {
          const map = {}
          for (const a of d.data?.allocations || []) {
            map[a.application_id] = Number(a.recommended_amount || 0)
          }
          setLatestOptAllocMap(map)
        }).catch(() => {})
      }
    }).catch(() => {})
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

  const getRecommendedAmount = (appObj) => {
    if (!appObj) return 0
    if (appObj.recommended_allocation_amount !== null && appObj.recommended_allocation_amount !== undefined) {
      return Number(appObj.recommended_allocation_amount)
    }
    if (latestOptAllocMap[appObj.id] !== undefined) {
      return Number(latestOptAllocMap[appObj.id])
    }
    return 0
  }

  const closeDetail = () => {
    setDetailOpen(false)
    setDetail(null)
    setDetailErr('')
    setDetailLoading(false)
    setMedDemoLookup(null)
    setSavedSummary(null)
    setErr('')
  }

  const openDetail = async (appId) => {
    setDetailOpen(true)
    setDetailLoading(true)
    setDetailErr('')
    setDetail(null)
    setMedDemoLookup(null)
    setErr('')
    setSavedSummary(null)
    try {
      const res = await api.get(`/applications/${appId}`)
      const data = res?.data
      if (!data) {
        setDetailErr('Application record could not be loaded.')
        return
      }
      setDetail(data)
      if ((data.status || '').toLowerCase().includes('clarification')) {
        setVerResult('clarification')
      } else {
        setVerResult(data.verification_result || 'pending')
      }
      setRemarks(data.officer_remarks || '')
      setMismatchText((data.mismatch_reasons || []).join('; '))
      const rec = getRecommendedAmount(data)
      if (data.approved_amount !== null && data.approved_amount !== undefined) {
        setApprovedAmt(String(data.approved_amount))
      } else if (rec > 0) {
        setApprovedAmt(String(rec))
      } else {
        setApprovedAmt('0')
      }

      // Read-only lookup against internal synthetic medical demo DB (never claimed as a live govt API)
      const firstCert = (data.family?.medical_conditions || []).find((m) => m.certificate_number && m.certificate_number.trim())
      if (firstCert) {
        try {
          const mv = await api.post('/medical/demo-verify-number', {
            certificate_number: firstCert.certificate_number.trim(),
            applicant_name: data.family?.head_name || '',
          })
          setMedDemoLookup(mv?.data || null)
        } catch {
          setMedDemoLookup({ error: true })
        }
      }
    } catch (error) {
      setDetailErr(error?.response?.data?.detail || 'Failed to load application comparison details. Please try again.')
    } finally {
      setDetailLoading(false)
    }
  }

  const verifyApp = async (e) => {
    e.preventDefault()
    if (!detail) return
    setErr('')
    const schemeObj = schemes.find((s) => s.id === detail.scheme_id)
    const minGrant = Number(schemeObj?.min_assistance ?? 0)
    const maxGrant = Number(schemeObj?.max_assistance ?? 500000)
    const recAmt = getRecommendedAmount(detail)
    const enteredNum = approvedAmt === '' ? 0 : Number(approvedAmt)
    const remainingBudget = Number(sharedOpt?.centralized_budget_limit ?? 0)

    if (isNaN(enteredNum) || enteredNum < 0) {
      setErr('Officer-approved amount cannot be negative or invalid.')
      return
    }
    if (verResult === 'verified') {
      if (recAmt <= 0 && enteredNum <= 0) {
        setErr('Cannot approve ₹0 subsidy allocation. Please enter a valid justified amount or keep verification pending/rejected.')
        return
      }
      if (detail.eligibility_status === 'ineligible' && enteredNum > 0) {
        setErr('Cannot approve a subsidy amount for an ineligible application.')
        return
      }
      if (enteredNum > 0 && (enteredNum < minGrant || enteredNum > maxGrant)) {
        setErr(`Approved amount must be within the scheme's permitted limits (${formatINR(minGrant)} – ${formatINR(maxGrant)}).`)
        return
      }
      if (remainingBudget > 0 && enteredNum > remainingBudget) {
        setErr(`Amount exceeds available remaining district budget (${formatINR(remainingBudget)}).`)
        return
      }
      if (Math.abs(enteredNum - recAmt) > 0.01 && remarks.trim().length < 4) {
        setErr('A mandatory justification in Officer Remarks is required when modifying the AI-recommended amount.')
        return
      }
    }
    if ((verResult === 'mismatch' || verResult === 'rejected' || verResult === 'clarification') && remarks.trim().length < 4 && mismatchText.trim().length < 4) {
      setErr('Please provide mandatory remarks/justification explaining the mismatch, clarification request, or rejection.')
      return
    }

    setSaving(true)
    try {
      const apiVerResult = verResult === 'rejected' ? 'mismatch' : (verResult === 'clarification' ? 'pending' : verResult)
      const statusOverride = verResult === 'rejected'
        ? 'Rejected'
        : (verResult === 'clarification' ? 'Clarification Requested' : undefined)
      await api.put(`/applications/${detail.id}/verify`, {
        verification_result: apiVerResult,
        officer_remarks: remarks.trim() || (
          verResult === 'rejected'
            ? `Rejected: ${mismatchText.trim()}`
            : verResult === 'clarification'
              ? `Clarification Requested: ${mismatchText.trim()}`
              : 'Verified after official side-by-side comparison.'
        ),
        mismatch_reasons: (verResult === 'mismatch' || verResult === 'rejected') && (mismatchText.trim() || remarks.trim()) ? [mismatchText.trim() || remarks.trim()] : [],
        approved_amount: verResult === 'verified' ? enteredNum : (verResult === 'rejected' ? 0 : null),
        status_override: statusOverride,
      })

      setSavedSummary({
        application_code: detail.application_code,
        original_recommended: recAmt,
        final_approved: verResult === 'verified' ? enteredNum : 0,
        verification_result: verResult === 'clarification' ? 'CLARIFICATION REQUESTED' : verResult.toUpperCase(),
        remarks: remarks.trim() || mismatchText.trim() || 'Official review saved.',
        officer_id: user?.employee_id || 'Officer',
        timestamp: new Date().toLocaleString(),
      })
      setMsg(`Official decision saved for ${detail.application_code}.`)
      load()
    } catch (error) {
      setErr(error.response?.data?.detail || 'Could not save official decision.')
    } finally {
      setSaving(false)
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
  const schemeObj = schemes.find((s) => s.id === detail?.scheme_id)

  // Build HONEST side-by-side comparison rows (never fabricates live govt API data!)
  const buildComparisonRows = () => {
    if (!fam) return []
    const famVerified = fam.verification_status === 'verified'
    const famMismatch = fam.verification_status === 'mismatch'
    const baseStatus = famVerified ? 'Match' : (famMismatch ? 'Mismatch' : 'Requires Officer Review')
    const baseNote = famVerified
      ? 'Reviewed and confirmed by officer against submitted documentation.'
      : famMismatch
        ? 'Discrepancy flagged by welfare officer; review remarks.'
        : 'No live external government registry connected — requires officer verification against submitted records.'

    const docs = Array.isArray(fam.documents) ? fam.documents : []
    const members = Array.isArray(fam.members) ? fam.members : []
    const pwdDetails = Array.isArray(fam.pwd_details) ? fam.pwd_details : []
    const medConditions = Array.isArray(fam.medical_conditions) ? fam.medical_conditions : []
    const existingBenefits = Array.isArray(fam.existing_benefits) ? fam.existing_benefits.filter(Boolean) : []

    const totalMem = Number(fam.family_size ?? members.length ?? 0)
    const savedMemCount = members.length

    const hasRcDoc = docs.some((d) => (d.doc_type || '').toLowerCase() === 'ration_card')
    const incomeDoc = docs.find((d) => ['income_certificate', 'income_proof'].includes((d.doc_type || '').toLowerCase()))
    const housingDoc = docs.find((d) => ['housing_proof', 'address_proof', 'residence_certificate', 'land_document'].includes((d.doc_type || '').toLowerCase()))
    const pwdDoc = docs.find((d) => ['pwd_certificate', 'udid', 'disability_certificate'].includes((d.doc_type || '').toLowerCase()))
    const medDoc = docs.find((d) => ['medical_certificate', 'medical_report', 'prescription'].includes((d.doc_type || '').toLowerCase()))
    const medHospMatched = medConditions.some((m) => m.is_authorized_govt_hospital)
    const medCertNo = medConditions.find((m) => m.certificate_number)?.certificate_number || medDoc?.doc_number || ''
    const medStatuses = medConditions.map((m) => (m.verification_status || '').toUpperCase())
    const hasMedClaim = Boolean(
      fam.has_medical_condition
      || Number(fam.monthly_medical_expenses || 0) > 0
      || Number(fam.annual_medical_expenses || 0) > 0
      || medConditions.length > 0
    )

    const employedCnt = Number(fam.earning_members ?? 0)
    const isEmployedDeclared = (fam.employment_status || '').toLowerCase() !== 'unemployed' && employedCnt > 0
    const schemeReqText = Array.isArray(schemeObj?.required_documents) ? schemeObj.required_documents.join(' ').toLowerCase() : ''
    const rationRequired = schemeReqText.includes('ration') || schemeReqText.includes('rice card')
    const hasRcSubmitted = Boolean((fam.ration_card_number && fam.ration_card_number.trim()) || hasRcDoc)

    const housingLabel = fam.housing_condition
      ? String(fam.housing_condition).replaceAll('_', ' ').replaceAll('-', ' ').replace(/\b\w/g, (c) => c.toUpperCase())
      : 'Not declared'
    const sanitationLabel = typeof fam.sanitation_access === 'boolean'
      ? (fam.sanitation_access ? 'Available' : 'Not available')
      : (fam.sanitation_access ? String(fam.sanitation_access).replaceAll('_', ' ') : '')
    const annualMedVal = Number(fam.annual_medical_expenses || 0) || (Number(fam.monthly_medical_expenses || 0) * 12)
    const monthlyMedVal = Number(fam.monthly_medical_expenses || 0) || Math.round(annualMedVal / 12)

    const incomeHasRecord = Boolean((fam.income_certificate_number && fam.income_certificate_number.trim()) || incomeDoc)
    const incomeStatus = !incomeHasRecord
      ? 'Government Record Not Available'
      : (incomeDoc?.verification_status === 'verified' || famVerified
        ? 'Match'
        : (incomeDoc?.verification_status === 'mismatch' || famMismatch ? 'Mismatch' : 'Requires Officer Review'))

    const pwdHasClaim = Boolean(fam.has_disability || pwdDetails.length > 0 || pwdDoc)
    const pwdHasRecord = Boolean(pwdDetails.some((p) => p.udid_number || p.certificate_number) || pwdDoc)
    const pwdStatus = !pwdHasClaim
      ? 'Not Applicable'
      : (pwdDetails.some((p) => p.verification_status === 'verified') || pwdDoc?.verification_status === 'verified'
        ? 'Match'
        : (pwdDetails.some((p) => p.verification_status === 'mismatch' || p.verification_status === 'rejected') || pwdDoc?.verification_status === 'mismatch'
          ? 'Mismatch'
          : (pwdHasRecord ? 'Requires Officer Review' : 'Government Record Not Available')))

    const medDemoFound = Boolean(medDemoLookup && !medDemoLookup.error && medDemoLookup.found && medDemoLookup.record)
    const medDemoMismatch = Boolean(medDemoLookup && !medDemoLookup.error && medDemoLookup.found && medDemoLookup.name_matched === false)
    const medDemoText = medDemoFound
      ? `Demo DB Match (Synthetic Test Data): ${medDemoLookup.record.doctor_name || 'Doctor'} • ${medDemoLookup.record.hospital_name || 'Hospital'} • Issued ${medDemoLookup.record.issue_date || '—'} • ${medDemoLookup.matching_result}`
      : (medDemoLookup && !medDemoLookup.error && medDemoLookup.found === false
        ? `Demo DB Lookup (Synthetic Test Data): ${medDemoLookup.matching_result || 'Certificate Number Not Found'}`
        : null)

    const medHasRecord = Boolean(medCertNo || medHospMatched || medDoc || medDemoFound)
    const medStatus = !hasMedClaim
      ? 'Not Applicable'
      : (medStatuses.some((s) => s === 'VERIFIED') || medDoc?.verification_status === 'verified'
        ? 'Match'
        : (medStatuses.some((s) => s === 'REJECTED' || s === 'MISMATCH') || medDoc?.verification_status === 'mismatch' || medDemoMismatch
          ? 'Mismatch'
          : (medHasRecord ? 'Requires Officer Review' : 'Government Record Not Available')))

    const housingStatus = !housingDoc
      ? 'Government Record Not Available'
      : (housingDoc.verification_status === 'verified'
        ? 'Match'
        : (housingDoc.verification_status === 'mismatch' ? 'Mismatch' : 'Requires Officer Review'))

    const benefitsStatus = famVerified
      ? 'Match'
      : (famMismatch && existingBenefits.length > 0
        ? 'Mismatch'
        : (existingBenefits.length > 0 ? 'Requires Officer Review' : 'Government Record Not Available'))

    const locationParts = [fam.village_or_town, fam.municipality, fam.mandal, fam.district].filter(Boolean)

    return [
      {
        label: 'Applicant Name',
        citizen: fam.head_name || 'Not declared',
        official: famVerified ? (fam.head_name || 'Confirmed') : (famMismatch ? 'Mismatch flagged by officer' : 'No external identity registry linked — awaiting officer check'),
        status: baseStatus,
        note: baseNote,
      },
      {
        label: 'Household ID',
        citizen: fam.family_code || '—',
        official: fam.family_code || 'Record missing',
        status: fam.family_code ? 'Match' : 'Government Record Not Available',
        note: fam.family_code ? 'Internal NyayaSetu household identifier matches database record.' : 'Household ID is missing from the record.',
      },
      {
        label: 'Household Size',
        citizen: totalMem > 0 ? `${totalMem} member(s)` : 'Not declared',
        official: savedMemCount > 0 ? `${savedMemCount} member(s) saved in household database` : 'No individual member records saved',
        status: savedMemCount === 0
          ? 'Government Record Not Available'
          : (savedMemCount === totalMem ? 'Match' : (famMismatch ? 'Mismatch' : 'Requires Officer Review')),
        note: savedMemCount === 0
          ? 'No member roster rows found for cross-checking declared size.'
          : (savedMemCount === totalMem
            ? 'Saved household member list matches declared household size.'
            : `Declared size (${totalMem}) differs from saved member rows (${savedMemCount}).`),
      },
      {
        label: 'Annual Household Income',
        citizen: fam.annual_income !== null && fam.annual_income !== undefined ? formatINR(fam.annual_income) : 'Not declared',
        official: incomeHasRecord
          ? [fam.income_certificate_number ? `Income Cert #${fam.income_certificate_number}` : null, incomeDoc ? `Uploaded: ${incomeDoc.original_filename}` : null].filter(Boolean).join(' • ')
          : 'No Income Certificate record attached',
        status: incomeStatus,
        note: incomeHasRecord ? baseNote : 'Income certificate is optional; absence is not automatically treated as a mismatch.',
      },
      {
        label: 'Medical Expenses & Records',
        citizen: hasMedClaim
          ? `${formatINR(monthlyMedVal)}/mo (${formatINR(annualMedVal)}/yr)${medConditions.length ? ` • ${medConditions.length} condition(s)` : ''}`
          : 'None reported',
        official: !hasMedClaim
          ? 'No medical record on file'
          : (medHasRecord || medDemoText
            ? [medCertNo ? `Cert #${medCertNo}` : null, medHospMatched ? 'Listed in WG Govt. Hospital directory' : null, medDoc ? `Doc: ${medDoc.original_filename}` : null, medDemoText].filter(Boolean).join(' • ')
            : 'No medical certificate or hospital record attached'),
        status: medStatus,
        note: !hasMedClaim
          ? 'No medical expense or condition claim submitted.'
          : (medDemoFound
            ? 'Matched inside internal synthetic demo medical table (NOT a live government hospital API). Officer verification is still mandatory.'
            : (medHasRecord
              ? 'Hospital listing / certificate number does not auto-verify authenticity; no live government hospital API is connected.'
              : 'Applicant declared medical expenses without an attached certificate record.')),
      },
      {
        label: 'Employment Status',
        citizen: isEmployedDeclared ? 'Employed' : 'Unemployed',
        official: 'Informational Only — Not compared or verified against government records.',
        status: 'DISPLAY_ONLY',
        note: 'Retained solely as an applicant-declared factor in NAYANA AI vulnerability assessment. No verification task or officer action applies.',
      },
      {
        label: 'Disability Needs (PwBD)',
        citizen: pwdHasClaim
          ? `${pwdDetails.length || 1} member(s) reported${pwdDetails[0]?.disability_percentage ? ` (${pwdDetails[0].disability_percentage}%)` : ''}`
          : 'None reported',
        official: !pwdHasClaim
          ? 'No disability record on file'
          : (pwdHasRecord
            ? [pwdDetails[0]?.udid_number ? `UDID: ${pwdDetails[0].udid_number}` : null, pwdDetails[0]?.certificate_number ? `Cert #${pwdDetails[0].certificate_number}` : null, pwdDoc ? `Doc: ${pwdDoc.original_filename}` : null].filter(Boolean).join(' • ')
            : 'No UDID or disability certificate attached'),
        status: pwdStatus,
        note: !pwdHasClaim
          ? 'No disability claim submitted.'
          : (pwdHasRecord ? 'UDID / disability certificate requires authorized officer review.' : 'Disability claimed without a linked UDID/certificate record.'),
      },
      {
        label: 'Housing Conditions',
        citizen: `${housingLabel}${sanitationLabel ? ` • Sanitation: ${sanitationLabel}` : ''}`,
        official: housingDoc
          ? `Uploaded: ${housingDoc.original_filename} (${housingDoc.verification_status || 'pending'})`
          : 'No housing or residence proof document attached',
        status: housingStatus,
        note: housingDoc
          ? 'Review uploaded residence/housing document against applicant declaration.'
          : 'No housing verification record available in the database; not treated as a mismatch.',
      },
      {
        label: 'Existing Welfare Benefits',
        citizen: existingBenefits.length > 0 ? existingBenefits.join(', ') : 'None declared',
        official: famVerified
          ? `Reviewed by officer (${existingBenefits.length ? existingBenefits.join(', ') : 'No active benefits recorded'})`
          : 'No external welfare benefit registry record available',
        status: benefitsStatus,
        note: famVerified
          ? 'Officer confirmed declared existing benefits during review.'
          : 'Live cross-scheme benefit registry API is not connected; please review manually if benefits are declared.',
      },
      {
        label: 'Ration Card Document',
        citizen: fam.has_ration_card
          ? `${(fam.ration_card_type || 'Card').toUpperCase()} (${fam.ration_card_number || 'Number not submitted'})`
          : 'Not submitted',
        official: !rationRequired && !hasRcSubmitted
          ? 'Not required for this scheme'
          : (hasRcSubmitted ? (hasRcDoc ? 'Ration card copy uploaded' : 'Card number provided (scan optional)') : 'Required Document Not Submitted'),
        status: !rationRequired && !hasRcSubmitted
          ? 'Not Required'
          : (hasRcSubmitted ? (famVerified ? 'Match' : (famMismatch ? 'Mismatch' : 'Requires Officer Review')) : 'Mismatch'),
        note: !rationRequired && !hasRcSubmitted
          ? 'This scheme does not explicitly require a ration card — does not trigger pending/rejection or reduce vulnerability score.'
          : (hasRcSubmitted ? 'Ration card record available for officer review.' : 'Required Document Not Submitted — please request the missing document.'),
      },
      {
        label: 'Other Household Information',
        citizen: [
          locationParts.length ? `Location: ${locationParts.join(', ')}${fam.pincode ? ` - ${fam.pincode}` : ''}` : null,
          `Dependents: ${fam.dependents_count ?? 0} (Elderly: ${fam.elderly_dependents ?? 0}, Children: ${fam.children_count ?? 0})`,
          fam.bank_account_linked ? 'Bank Account: Linked' : 'Bank Account: Not linked',
        ].filter(Boolean).join(' • '),
        official: famVerified
          ? 'Household record confirmed by officer'
          : (famMismatch ? 'Discrepancy flagged in household profile' : 'Stored in NyayaSetu database — awaiting officer check'),
        status: baseStatus,
        note: 'Location, dependency profile, and bank linkage details from the household registration record.',
      },
    ]
  }

  const compareRows = buildComparisonRows()
  const comparableRows = compareRows.filter(
    (r) => r.status !== 'DISPLAY_ONLY' && r.status !== 'Not Required' && r.status !== 'Not Applicable'
  )
  const compareSummary = {
    match: comparableRows.filter((r) => r.status === 'Match').length,
    mismatch: comparableRows.filter((r) => r.status === 'Mismatch').length,
    review: comparableRows.filter((r) => r.status === 'Requires Officer Review').length,
    unavailable: comparableRows.filter((r) => r.status === 'Government Record Not Available').length,
  }
  const hasAnyGovRecord = Boolean(
    fam && (
      (Array.isArray(fam.documents) && fam.documents.length > 0)
      || (fam.income_certificate_number && fam.income_certificate_number.trim())
      || (fam.ration_card_number && fam.ration_card_number.trim())
      || (Array.isArray(fam.medical_conditions) && fam.medical_conditions.some((m) => m.certificate_number || m.is_authorized_govt_hospital))
      || (Array.isArray(fam.pwd_details) && fam.pwd_details.some((p) => p.udid_number || p.certificate_number))
    )
  )
  const recAmtForModal = getRecommendedAmount(detail)
  const enteredAmtNum = approvedAmt === '' ? 0 : Number(approvedAmt)
  const amtDifference = enteredAmtNum - recAmtForModal

  return (
    <div>
      <PageHeader
        title="Priority List & Officer Verification Console"
        subtitle="West Godavari District — AI ranks multidimensional vulnerability; ONLY authorized officers verify documents & decide final allocations."
      />

      {msg && <Alert type="success" className="mb-4">{msg}</Alert>}

      <div className="flex flex-wrap gap-2 mb-4">
        {[
          { k: 'ALL', label: 'All Priorities' },
          { k: 'High Priority', label: 'High Priority (70–100)' },
          { k: 'Medium Priority', label: 'Medium Priority (40–69.99)' },
          { k: 'Low Priority', label: 'Low Priority (0–39.99)' },
        ].map((tb) => (
          <button
            key={tb.k}
            type="button"
            onClick={() => setPriority(tb.k)}
            className={`rounded-full px-4 py-1.5 text-xs font-bold border transition ${
              priority === tb.k
                ? 'bg-violet-600 text-white border-violet-600 shadow-sm'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-violet-50'
            }`}
          >
            {tb.label}
          </button>
        ))}
      </div>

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
              <thead className="bg-navy-900 text-white uppercase tracking-wide">
                <tr>
                  <th className="px-3 py-3">Rank</th>
                  <th className="px-3 py-3">Household ID</th>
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
              <tbody className="divide-y divide-slate-100">
                {rows.map((r, idx) => (
                  <tr key={r.application_id} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 font-extrabold text-violet-700">#{idx + 1}</td>
                    <td className="px-3 py-2.5 font-mono font-semibold text-navy-900">{r.family_code}</td>
                    <td className="px-3 py-2.5 font-semibold text-navy-900">
                      {r.applicant_name}
                      {r.has_disability && <span className="ml-1.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] text-indigo-700 font-bold">PwBD</span>}
                      {r.has_medical_condition && <span className="ml-1 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] text-rose-700 font-bold">MED</span>}
                    </td>
                    <td className="px-3 py-2.5">{r.mandal}, <span className="text-slate-500">{r.village_or_town}</span></td>
                    <td className="px-3 py-2.5 max-w-[150px] truncate">{r.scheme_name}</td>
                    <td className="px-3 py-2.5">{formatINR(r.household_income)} <span className="text-slate-500 capitalize">({r.ration_card_type})</span></td>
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

      {/* UPGRADED PART 3: COMPREHENSIVE GOVERNMENT VERIFICATION & SUBSIDY ALLOCATION POPUP */}
      <Modal
        open={detailOpen}
        onClose={closeDetail}
        title={`Government Verification & Subsidy Allocation — ${detail?.application_code || 'Inspect Household'}`}
        maxWidth="max-w-5xl"
      >
        {detailLoading ? (
          <LoadingState message="Loading applicant and government comparison records..." />
        ) : detailErr ? (
          <div className="space-y-4">
            <Alert type="error" title="Could not load household comparison">{detailErr}</Alert>
            <div className="flex justify-end">
              <button type="button" onClick={closeDetail} className="btn-secondary text-xs">Close</button>
            </div>
          </div>
        ) : !detail || !fam ? (
          <div className="space-y-4">
            <Alert type="warning" title="Record Unavailable">
              Household or application details are missing for this entry. Please refresh the queue and try again.
            </Alert>
            <div className="flex justify-end">
              <button type="button" onClick={closeDetail} className="btn-secondary text-xs">Close</button>
            </div>
          </div>
        ) : (
          <div className="space-y-5 text-xs">
            {err && <Alert type="error">{err}</Alert>}

            {/* 1. APPLICANT INFORMATION HEADER */}
            <div className="rounded-xl bg-navy-900 text-white p-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              <div><span className="text-[10px] text-slate-300 block">Application ID</span><strong className="font-mono">{detail.application_code}</strong></div>
              <div><span className="text-[10px] text-slate-300 block">Family ID</span><strong className="font-mono">{fam.family_code}</strong></div>
              <div><span className="text-[10px] text-slate-300 block">Applicant</span><strong>{fam.head_name}</strong></div>
              <div className="col-span-2 sm:col-span-1"><span className="text-[10px] text-slate-300 block">Welfare Scheme</span><strong>{detail.scheme_name}</strong></div>
              <div><span className="text-[10px] text-slate-300 block">NAYANA Score</span><strong className="text-amber-300">{assess ? `${assess.total_score.toFixed(1)}/100` : 'Unassessed'}</strong></div>
              <div><span className="text-[10px] text-slate-300 block">Requested</span><strong>{formatINR(detail.requested_amount)}</strong></div>
              <div><span className="text-[10px] text-slate-300 block">Status</span><strong className="text-amber-200">{detail.status}</strong></div>
            </div>

            {/* DATA SOURCE CONNECTION STATUS (HONEST DISCLOSURE) */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 grid sm:grid-cols-3 gap-2.5 text-[11px]">
              <div className="flex items-start gap-2">
                <span className="mt-1 h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
                <div>
                  <p className="font-bold text-slate-900">Applicant Data Backend: Connected</p>
                  <p className="text-[10px] text-slate-600">Source: <span className="font-mono">GET /api/applications/{'{id}'}</span> → SQLite <span className="font-mono">nyayasetu.db</span></p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <span className="mt-1 h-2 w-2 rounded-full bg-rose-500 shrink-0" />
                <div>
                  <p className="font-bold text-slate-900">Government Records Backend: Not Connected</p>
                  <p className="text-[10px] text-slate-600">No live external govt. API (EPDS / MeeSeva / UIDAI / UDID / Benefit Registry) is configured.</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <span className="mt-1 h-2 w-2 rounded-full bg-amber-500 shrink-0" />
                <div>
                  <p className="font-bold text-slate-900">Medical Cert. Lookup: Demo DB Only</p>
                  <p className="text-[10px] text-slate-600">Uses <span className="font-mono">synthetic_medical_certificates</span> (fictional test data, not a live hospital API).</p>
                </div>
              </div>
            </div>

            {/* 2. SIDE-BY-SIDE INFORMATION VERIFICATION */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-navy-900">Applicant-Declared vs. Available Government Records</h3>
                <span className="text-[10px] text-slate-500">Live external government APIs are not connected; status reflects actual database &amp; uploaded records only.</span>
              </div>

              <div className="flex flex-wrap gap-2 text-[10px] font-bold">
                <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-emerald-700">Match: {compareSummary.match}</span>
                <span className="rounded-full bg-rose-50 border border-rose-200 px-2.5 py-1 text-rose-700">Mismatch: {compareSummary.mismatch}</span>
                <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-amber-800">Requires Officer Review: {compareSummary.review}</span>
                <span className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-1 text-slate-700">Government Record Not Available: {compareSummary.unavailable}</span>
              </div>

              {!hasAnyGovRecord && (
                <Alert type="info" className="text-[11px]">
                  No external government comparison records or uploaded supporting documents are currently attached for this household. Missing records are shown as <strong>Government Record Not Available</strong> rather than mismatches.
                </Alert>
              )}

              <div className="grid md:grid-cols-2 gap-3 text-[11px]">
                <div className="rounded-t-xl bg-blue-900 text-white px-3.5 py-2 font-bold uppercase tracking-wide hidden md:block">
                  A. Applicant-Declared Information
                </div>
                <div className="rounded-t-xl bg-slate-800 text-white px-3.5 py-2 font-bold uppercase tracking-wide hidden md:block">
                  B. Available Government Records
                </div>
              </div>

              <div className="space-y-2">
                {compareRows.map((row) => {
                  const rowBorder =
                    row.status === 'DISPLAY_ONLY'
                      ? 'border-slate-200 bg-white'
                      : row.status === 'Match'
                        ? 'border-emerald-200 bg-emerald-50/25'
                        : row.status === 'Mismatch'
                          ? 'border-rose-300 bg-rose-50/40'
                          : row.status === 'Government Record Not Available' || row.status === 'Not Applicable' || row.status === 'Not Required'
                            ? 'border-slate-200 bg-slate-50/50'
                            : 'border-amber-200 bg-amber-50/30'
                  return (
                    <div key={row.label} className={`grid md:grid-cols-2 gap-3 rounded-xl border p-3 ${rowBorder}`}>
                      <div>
                        <p className="text-[10px] font-bold uppercase text-slate-500 md:hidden">Applicant-Declared</p>
                        <p className="font-bold text-navy-900">{row.label}</p>
                        <p className="text-slate-700 mt-0.5">{row.citizen}</p>
                      </div>
                      <div className="md:border-l md:border-slate-200 md:pl-3 space-y-1">
                        <p className="text-[10px] font-bold uppercase text-slate-500 md:hidden">Available Government Record</p>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-navy-900">{row.official}</span>
                          {row.status === 'DISPLAY_ONLY' ? (
                            <span className="rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700">Applicant-Declared</span>
                          ) : (
                            <CompareBadge status={row.status} />
                          )}
                        </div>
                        <p className="text-[10px] text-slate-600">{row.note}</p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Uploaded Supporting Documents quick review */}
            {fam.documents?.length > 0 && (
              <div className="space-y-2">
                <p className="font-bold text-navy-900 flex items-center gap-1.5"><FileText className="h-4 w-4 text-amber-600" /> Uploaded Supporting Documents ({fam.documents.length})</p>
                {fam.documents.map((d) => (
                  <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3">
                    <div>
                      <p className="font-semibold text-navy-900">{d.original_filename} <span className="text-slate-500 capitalize">({d.doc_type.replaceAll('_', ' ')})</span></p>
                      <p className="text-slate-500">#{d.doc_number || 'No number'} {d.mismatch_reason ? `• Mismatch: ${d.mismatch_reason}` : ''}</p>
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

            {/* 3. AI-RECOMMENDED SUBSIDY ALLOCATION */}
            <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-violet-950">AI-Recommended Subsidy Allocation</h3>
                <span className="text-[11px] font-semibold text-violet-800">
                  Separate from NAYANA vulnerability score ({assess ? `${assess.total_score.toFixed(1)}/100` : '—'})
                </span>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div className="rounded-lg bg-white border border-violet-200 p-2.5">
                  <p className="text-[10px] text-slate-500">Scheme Permitted Grant</p>
                  <p className="font-bold text-navy-900">{schemeObj ? `${formatINR(schemeObj.min_assistance)} – ${formatINR(schemeObj.max_assistance)}` : '—'}</p>
                </div>
                <div className="rounded-lg bg-white border border-violet-200 p-2.5">
                  <p className="text-[10px] text-slate-500">Requested Amount</p>
                  <p className="font-bold text-navy-900">{formatINR(detail.requested_amount)}</p>
                </div>
                <div className="rounded-lg bg-white border border-violet-200 p-2.5">
                  <p className="text-[10px] text-slate-500">AI / OR-Tools Recommendation</p>
                  <p className="text-base font-extrabold text-violet-700">{formatINR(recAmtForModal)}</p>
                </div>
                <div className="rounded-lg bg-white border border-violet-200 p-2.5">
                  <p className="text-[10px] text-slate-500">Available District Budget</p>
                  <p className="font-bold text-emerald-700">{sharedOpt ? formatINR(sharedOpt.centralized_budget_limit) : '—'}</p>
                </div>
              </div>
              <p className="text-[11px] text-slate-700">
                <strong>Explanation:</strong>{' '}
                {recAmtForModal > 0
                  ? `Recommended by the latest OR-Tools optimization run using NAYANA vulnerability score (${assess ? assess.total_score.toFixed(1) : '—'}/100), eligibility status (${detail.eligibility_status}), and budget rules.`
                  : 'Currently ₹0 recommended (either not selected in the latest OR-Tools budget run, awaiting document verification, or ineligible). Final approval of ₹0 is blocked.'}
              </p>
            </div>

            {/* 4. AUTHORIZED GOVERNMENT OFFICER VERIFICATION & FINAL DECISION */}
            <form onSubmit={verifyApp} className="rounded-xl border-2 border-navy-800/20 bg-white p-4 space-y-4">
              <h3 className="text-sm font-bold text-navy-900 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-navy-800" /> Authorized Government Officer Verification &amp; Final Decision
              </h3>

              {recAmtForModal <= 0 && (
                <Alert type="warning" className="text-[11px]">
                  <AlertTriangle className="h-3.5 w-3.5 inline mr-1" />
                  No positive AI recommendation exists for this record (₹0). Enter a justified eligible amount within scheme limits only after verification, or mark as Pending / Mismatch / Rejected.
                </Alert>
              )}

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="label-text" htmlFor="ov-res">Government Verification Result</label>
                  <select id="ov-res" className="input-field py-2 text-xs" value={verResult} onChange={(e) => setVerResult(e.target.value)}>
                    <option value="verified">Verified</option>
                    <option value="mismatch">Mismatch – Further Review Required</option>
                    <option value="clarification">Request Clarification</option>
                    <option value="pending">Pending Verification</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>

                <div>
                  <label className="label-text" htmlFor="ov-ai-ro">AI-Recommended Amount</label>
                  <input id="ov-ai-ro" readOnly className="input-field py-2 text-xs bg-slate-50 font-mono font-bold text-violet-700" value={formatINR(recAmtForModal)} />
                </div>

                <div>
                  <label className="label-text" htmlFor="ov-amt">Officer-Approved Allocation (INR)</label>
                  <input
                    id="ov-amt"
                    type="number"
                    min="0"
                    disabled={verResult !== 'verified'}
                    className="input-field py-2 text-xs font-mono font-bold"
                    value={approvedAmt}
                    onChange={(e) => setApprovedAmt(e.target.value)}
                  />
                </div>
              </div>

              {/* Amount Comparison Strip */}
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[11px]">
                <span><strong>AI Recommended:</strong> {formatINR(recAmtForModal)}</span>
                <span><strong>Officer Entered:</strong> {formatINR(verResult === 'verified' ? enteredAmtNum : 0)}</span>
                <span className={amtDifference !== 0 && verResult === 'verified' ? 'font-bold text-blue-700' : 'text-slate-600'}>
                  <strong>Difference:</strong> {verResult === 'verified' ? `${amtDifference >= 0 ? '+' : ''}${formatINR(amtDifference)}` : '—'}
                </span>
              </div>

              {(verResult === 'mismatch' || verResult === 'rejected' || verResult === 'clarification') && (
                <div>
                  <label className="label-text" htmlFor="ov-mm">
                    {verResult === 'clarification' ? 'Clarification Needed *' : 'Discrepancy / Rejection Reason *'}
                  </label>
                  <input
                    id="ov-mm"
                    className="input-field py-2 text-xs"
                    value={mismatchText}
                    onChange={(e) => setMismatchText(e.target.value)}
                    placeholder={verResult === 'clarification' ? 'Specify what document or detail needs clarification...' : 'Explain what mismatch or issue occurred...'}
                  />
                </div>
              )}

              <div>
                <label className="label-text" htmlFor="ov-rem">
                  Officer Remarks &amp; Justification {(verResult !== 'verified' || Math.abs(amtDifference) > 0.01) ? '*' : ''}
                </label>
                <textarea id="ov-rem" rows={2} className="input-field text-xs" value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Record official verification remarks and justification for any change..." />
              </div>

              {/* 5. AFTER SAVING DECISION SUMMARY */}
              {savedSummary && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-300 p-3.5 text-[11px] text-emerald-950 space-y-1">
                  <p className="font-bold text-emerald-900">Saved Decision Summary — {savedSummary.application_code}</p>
                  <p>
                    <strong>Original AI Recommendation:</strong> {formatINR(savedSummary.original_recommended)} &bull;{' '}
                    <strong>Final Officer Approved:</strong> {formatINR(savedSummary.final_approved)} &bull;{' '}
                    <strong>Verification Result:</strong> {savedSummary.verification_result}
                  </p>
                  <p>
                    <strong>Officer ID:</strong> <span className="font-mono">{savedSummary.officer_id}</span> &bull;{' '}
                    <strong>Timestamp:</strong> {savedSummary.timestamp} &bull;{' '}
                    <strong>Remarks:</strong> {savedSummary.remarks}
                  </p>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button type="button" onClick={closeDetail} className="btn-secondary text-xs">Close</button>
                <button
                  type="submit"
                  disabled={saving || (verResult === 'verified' && recAmtForModal <= 0 && enteredAmtNum <= 0)}
                  className="btn-ink text-xs"
                >
                  {saving ? 'Saving...' : 'Save Official Decision'}
                </button>
              </div>
            </form>
          </div>
        )}
      </Modal>
    </div>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Upload,
  FileText,
  BrainCircuit,
  ShieldAlert,
  Edit3,
  Building2,
  Search,
  Users,
  X,
} from 'lucide-react'
import { api, formatINR } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { Alert, LoadingState, PageHeader, StatusBadge, VulnerabilityBar } from '../../components/UI'

const STEPS = [
  { id: 1, label: 'Basic & Location' },
  { id: 2, label: 'Financial & Burden' },
  { id: 3, label: 'Ration / Income Cert' },
  { id: 4, label: 'PwBD & UDID' },
  { id: 5, label: 'Medical & Docs' },
  { id: 6, label: 'Review & Confirm' },
]

const BENEFIT_OPTIONS = ['NTR Bharosa', 'PDS Rice Card', 'Deepam 2.0', 'PM-KISAN', 'Talliki Vandanam', 'MGNREGA', 'PMAY']
const MANDATORY_RC_MSG = 'Ration Card Number is mandatory. Please enter your Ration Card Number to continue.'
const RC_FORMAT_RE = /^[A-Za-z0-9][A-Za-z0-9\-/]{3,31}$/

const HOSPITAL_TYPE_OPTIONS = [
  { value: 'ALL', label: 'All Hospital Types' },
  { value: 'DH', label: 'District Hospital (DH)' },
  { value: 'AH', label: 'Area Hospital (AH)' },
  { value: 'CHC', label: 'Community Health Centre (CHC)' },
  { value: 'PHC', label: 'Primary Health Centre (PHC)' },
  { value: 'UPHC', label: 'Urban Primary Health Centre (UPHC)' },
]

function MedStatusBadge({ status }) {
  const s = (status || 'NOT_SUBMITTED').toUpperCase()
  let cls = 'bg-slate-100 text-slate-700 border-slate-200'
  let label = 'NOT_SUBMITTED'
  if (s === 'VERIFIED') {
    cls = 'bg-emerald-50 text-emerald-700 border-emerald-200'
    label = 'VERIFIED'
  } else if (s === 'PENDING_VERIFICATION' || s === 'PENDING') {
    cls = 'bg-amber-50 text-amber-800 border-amber-200'
    label = 'PENDING_VERIFICATION'
  } else if (s === 'REJECTED' || s === 'MISMATCH') {
    cls = 'bg-rose-50 text-rose-700 border-rose-200'
    label = 'REJECTED'
  }
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold tracking-wide ${cls}`}>{label}</span>
}

function HospitalCascadePicker({ value, allHospitals, mandals, onSelect }) {
  const [stateFilter, setStateFilter] = useState('Andhra Pradesh')
  const [districtFilter, setDistrictFilter] = useState('West Godavari')
  const [mandalFilter, setMandalFilter] = useState('ALL')
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [searchText, setSearchText] = useState('')
  const [remoteHospitals, setRemoteHospitals] = useState(null)
  const [loadingHosp, setLoadingHosp] = useState(false)

  useEffect(() => {
    const params = new URLSearchParams()
    if (stateFilter && stateFilter !== 'ALL') params.set('state', stateFilter)
    if (districtFilter && districtFilter !== 'ALL') params.set('district', districtFilter)
    if (mandalFilter && mandalFilter !== 'ALL') params.set('mandal', mandalFilter)
    if (typeFilter && typeFilter !== 'ALL') params.set('facility_type', typeFilter)
    if (searchText.trim()) params.set('search', searchText.trim())

    let active = true
    setLoadingHosp(true)
    api
      .get(`/locations/hospitals?${params.toString()}`)
      .then((r) => {
        if (active) setRemoteHospitals(r.data.hospitals || [])
      })
      .catch(() => {
        if (active) setRemoteHospitals(allHospitals)
      })
      .finally(() => {
        if (active) setLoadingHosp(false)
      })
    return () => {
      active = false
    }
  }, [stateFilter, districtFilter, mandalFilter, typeFilter, searchText, allHospitals])

  const filteredList = remoteHospitals ?? allHospitals

  return (
    <div className="sm:col-span-2 lg:col-span-3 rounded-xl border border-blue-200 bg-blue-50/40 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-bold text-navy-900 flex items-center gap-1.5 uppercase tracking-wide">
          <Building2 className="h-3.5 w-3.5 text-blue-700" />
          Government Hospital Directory (State → District → Mandal → Type → Hospital)
        </p>
        <span className="text-[10px] font-semibold text-blue-800 bg-white border border-blue-200 rounded-full px-2 py-0.5">
          {loadingHosp ? 'Loading...' : `${filteredList.length} of ${allHospitals.length} facilities`}
        </span>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        <div>
          <label className="block text-[10px] font-semibold text-slate-600 mb-1">State</label>
          <select className="input-field py-1.5 text-xs" value={stateFilter} onChange={(e) => setStateFilter(e.target.value)}>
            <option value="Andhra Pradesh">Andhra Pradesh</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-semibold text-slate-600 mb-1">District</label>
          <select className="input-field py-1.5 text-xs" value={districtFilter} onChange={(e) => setDistrictFilter(e.target.value)}>
            <option value="West Godavari">West Godavari</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-semibold text-slate-600 mb-1">Mandal</label>
          <select className="input-field py-1.5 text-xs" value={mandalFilter} onChange={(e) => setMandalFilter(e.target.value)}>
            <option value="ALL">All 20 Mandals</option>
            {mandals.map((m) => (
              <option key={m.mandal} value={m.mandal}>{m.mandal}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-semibold text-slate-600 mb-1">Hospital Type</label>
          <select className="input-field py-1.5 text-xs" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            {HOSPITAL_TYPE_OPTIONS.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-semibold text-slate-600 mb-1">Search Hospital</label>
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              type="text"
              className="input-field py-1.5 pl-8 text-xs"
              placeholder="Tanuku, CHC, PHC..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div>
        <label className="block text-[10px] font-semibold text-slate-600 mb-1">Hospital Name (Select from DB Directory)</label>
        <select
          className="input-field py-2 text-xs font-medium"
          value={value.hospital_id || ''}
          onChange={(e) => {
            const chosenId = Number(e.target.value)
            const h = allHospitals.find((x) => x.id === chosenId) || filteredList.find((x) => x.id === chosenId)
            if (h) onSelect(h)
          }}
        >
          <option value="">-- Select Government Hospital ({filteredList.length} available) --</option>
          {filteredList.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name} — [{h.facility_category || h.facility_type}] • {h.mandal} ({h.ownership_type === 'government' ? 'Govt.' : 'Private'})
            </option>
          ))}
        </select>
        {filteredList.length === 0 && !loadingHosp && (
          <p className="text-[11px] text-amber-800 mt-1">No facilities match these filters. Select &ldquo;All 20 Mandals&rdquo; or &ldquo;All Hospital Types&rdquo; to broaden the search.</p>
        )}
      </div>
    </div>
  )
}

export function FamilyRegistration() {
  const { user } = useAuth()
  const [step, setStep] = useState(1)
  const [mandals, setMandals] = useState([])
  const [hospitals, setHospitals] = useState([])
  const [pwbdCats, setPwbdCats] = useState([])

  const [familyId, setFamilyId] = useState(null)
  const [familyCode, setFamilyCode] = useState(null)
  const [savedMembers, setSavedMembers] = useState([])
  const [documents, setDocuments] = useState([])
  const [assessment, setAssessment] = useState(null)
  const [confirmed, setConfirmed] = useState(false)
  const [confirmedAt, setConfirmedAt] = useState(null)
  const [version, setVersion] = useState(1)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [validatingRc, setValidatingRc] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [rcError, setRcError] = useState('')
  const [rcTouched, setRcTouched] = useState(false)
  const [certCheckByIdx, setCertCheckByIdx] = useState({})
  const [certCheckingIdx, setCertCheckingIdx] = useState(null)

  const checkMedicalCertNumber = async (idx, certNum, patientName) => {
    const trimmed = (certNum || '').trim()
    if (!trimmed) {
      setCertCheckByIdx((prev) => ({
        ...prev,
        [idx]: { matching_result: 'Not Submitted', demo_label: 'Demo Database Verification' },
      }))
      return
    }
    setCertCheckingIdx(idx)
    try {
      const res = await api.post('/medical/demo-verify-number', {
        certificate_number: trimmed,
        applicant_name: patientName || form.head_name || '',
      })
      setCertCheckByIdx((prev) => ({ ...prev, [idx]: res.data }))
    } catch {
      setCertCheckByIdx((prev) => ({
        ...prev,
        [idx]: { matching_result: 'Pending Verification', demo_label: 'Demo Database Verification' },
      }))
    } finally {
      setCertCheckingIdx(null)
    }
  }

  const [form, setForm] = useState({
    head_name: user?.full_name || '',
    head_age: 38,
    head_gender: 'Female',
    mobile_number: user?.phone || '',
    address: user?.address || '',
    state: 'Andhra Pradesh',
    district: 'West Godavari',
    mandal: user?.mandal || 'Bhimavaram',
    village_or_town: user?.village_or_town || 'Bhimavaram Town',
    municipality: 'Bhimavaram Municipality',
    pincode: user?.pincode || '534201',
    family_size: 4,

    annual_income: 180000,
    earning_members: 1,
    dependents_count: 3,
    children_count: 2,
    elderly_dependents: 0,
    employment_status: 'informal',
    occupation: '',
    single_earner: true,
    significant_responsibilities: false,
    housing_condition: 'semi_pucca',
    sanitation_access: true,
    bank_account_linked: true,
    existing_benefits: [],

    has_ration_card: true,
    ration_card_type: 'white',
    ration_card_number: '',
    income_certificate_number: '',

    has_disability: false,
    disability_severity: 'none',
    pwd_details: [],

    has_medical_condition: false,
    monthly_medical_expenses: 0,
    medical_conditions: [],
    notes: '',
    members: [],
  })

  const hydrateFamily = (f) => {
    setFamilyId(f.id)
    setFamilyCode(f.family_code)
    setSavedMembers(f.members || [])
    setDocuments(f.documents || [])
    setAssessment(f.latest_assessment)
    setConfirmed(!!f.citizen_confirmed)
    setConfirmedAt(f.citizen_confirmed_at)
    setVersion(f.application_version || 1)
    setForm({
      head_name: f.head_name || '',
      head_age: f.head_age ?? 38,
      head_gender: f.head_gender || 'Female',
      mobile_number: f.mobile_number || '',
      address: f.address || '',
      state: 'Andhra Pradesh',
      district: 'West Godavari',
      mandal: f.mandal || 'Bhimavaram',
      village_or_town: f.village_or_town || '',
      municipality: f.municipality || '',
      pincode: f.pincode || '534201',
      family_size: f.family_size ?? 4,
      annual_income: f.annual_income ?? '',
      earning_members: f.earning_members ?? 1,
      dependents_count: f.dependents_count ?? 0,
      children_count: f.children_count ?? 0,
      elderly_dependents: f.elderly_dependents ?? 0,
      employment_status: f.employment_status || 'informal',
      occupation: f.occupation || '',
      single_earner: !!f.single_earner,
      significant_responsibilities: !!f.significant_responsibilities,
      housing_condition: f.housing_condition || 'semi_pucca',
      sanitation_access: f.sanitation_access !== false,
      bank_account_linked: f.bank_account_linked !== false,
      existing_benefits: f.existing_benefits || [],
      has_ration_card: true,
      ration_card_type: f.ration_card_type && f.ration_card_type !== 'none' ? f.ration_card_type : 'white',
      ration_card_number: f.ration_card_number || '',
      income_certificate_number: f.income_certificate_number || '',
      has_disability: !!f.has_disability,
      disability_severity: f.disability_severity || 'none',
      pwd_details: f.pwd_details || [],
      has_medical_condition: !!f.has_medical_condition,
      monthly_medical_expenses: f.monthly_medical_expenses ?? 0,
      medical_conditions: f.medical_conditions || [],
      notes: f.notes || '',
      members: f.members || [],
    })
  }

  const refreshSavedMembers = (fid) => {
    if (!fid) return
    api.get(`/families/${fid}/members`).then((r) => setSavedMembers(r.data || [])).catch(() => {})
  }

  useEffect(() => {
    Promise.all([
      api.get('/locations/west-godavari'),
      api.get('/locations/hospitals'),
      api.get('/locations/pwbd-categories'),
      api.get('/families/me'),
    ])
      .then(([loc, hosp, pwd, fams]) => {
        setMandals(loc.data.mandals || [])
        setHospitals(hosp.data.hospitals || [])
        setPwbdCats(pwd.data.categories || [])
        if (fams.data.length > 0) {
          hydrateFamily(fams.data[0])
          refreshSavedMembers(fams.data[0].id)
        }
      })
      .finally(() => setLoading(false))
  }, [])

  // Fetch saved family_members whenever citizen opens Step 5
  useEffect(() => {
    if (step === 5 && familyId) {
      refreshSavedMembers(familyId)
    }
  }, [step, familyId])

  const selectedMandalObj = mandals.find((m) => m.mandal === form.mandal)

  const handleMandalChange = (mandalName) => {
    const found = mandals.find((m) => m.mandal === mandalName)
    setForm((f) => ({
      ...f,
      mandal: mandalName,
      village_or_town: found?.villages?.[0] || '',
      municipality: found?.urban_body || '',
      pincode: found?.pincode || '',
    }))
  }

  const toggleBenefit = (b) => {
    setForm((f) => ({
      ...f,
      existing_benefits: f.existing_benefits.includes(b)
        ? f.existing_benefits.filter((x) => x !== b)
        : [...f.existing_benefits, b],
    }))
  }

  const rcTrimmed = (form.ration_card_number || '').trim()
  const rcClientError = useMemo(() => {
    if (!rcTrimmed) return MANDATORY_RC_MSG
    if (!RC_FORMAT_RE.test(rcTrimmed)) {
      return 'Please enter a valid Ration Card Number (4–32 letters, numbers, hyphens, or slashes).'
    }
    return ''
  }, [rcTrimmed])

  const isRcValid = rcClientError === ''

  const validateRationCardWithBackend = async () => {
    setRcTouched(true)
    if (!isRcValid) {
      setRcError(rcClientError)
      setErr(rcClientError)
      return false
    }
    setValidatingRc(true)
    setErr('')
    setRcError('')
    try {
      await api.post('/families/validate-ration-card', {
        ration_card_number: rcTrimmed,
        ration_card_type: form.ration_card_type,
      })
      return true
    } catch (error) {
      const detail = error.response?.data?.detail || MANDATORY_RC_MSG
      setRcError(detail)
      setErr(detail)
      return false
    } finally {
      setValidatingRc(false)
    }
  }

  const saveDraft = async (silent = false) => {
    if (!isRcValid) {
      setRcTouched(true)
      setRcError(rcClientError)
      if (!silent) setErr(rcClientError)
      return null
    }
    setSaving(true)
    setErr('')
    if (!silent) setMsg('')
    try {
      const payload = {
        ...form,
        has_ration_card: true,
        ration_card_number: rcTrimmed,
        income_certificate_number: (form.income_certificate_number || '').trim() || null,
        head_age: form.head_age ? Number(form.head_age) : null,
        family_size: form.family_size ? Number(form.family_size) : null,
        annual_income: form.annual_income === '' ? null : Number(form.annual_income),
        earning_members: Number(form.earning_members || 0),
        dependents_count: Number(form.dependents_count || 0),
        children_count: Number(form.children_count || 0),
        elderly_dependents: Number(form.elderly_dependents || 0),
        monthly_medical_expenses: Number(form.monthly_medical_expenses || 0),
        annual_medical_expenses: Number(form.monthly_medical_expenses || 0) * 12,
        members: form.members
          .filter((m) => (m.name || '').trim())
          .map((m) => ({
            id: m.id || null,
            name: m.name.trim(),
            relationship_to_head: (m.relationship_to_head || 'Dependent').trim(),
            age: Number(m.age || 0),
            gender: m.gender || 'Other',
            is_dependent: !!m.is_dependent,
            has_disability: !!m.has_disability,
            employment_status: m.employment_status || 'none',
          })),
        pwd_details: form.has_disability
          ? form.pwd_details
              .filter((p) => p.member_name.trim())
              .map((p) => ({
                ...p,
                disability_percentage: p.disability_percentage ? Number(p.disability_percentage) : null,
              }))
          : [],
        medical_conditions: form.has_medical_condition
          ? form.medical_conditions
              .filter((mc) => (mc.member_name || '').trim() && (mc.condition_name || '').trim())
              .map((mc) => ({
                id: mc.id || null,
                family_member_id: mc.family_member_id ? Number(mc.family_member_id) : null,
                hospital_id: mc.hospital_id ? Number(mc.hospital_id) : null,
                document_id: mc.document_id ? Number(mc.document_id) : null,
                member_name: mc.member_name.trim(),
                condition_name: mc.condition_name.trim(),
                medical_details: mc.medical_details || null,
                treatment_ongoing: !!mc.treatment_ongoing,
                long_term_required: !!mc.long_term_required,
                monthly_expense: mc.monthly_expense ? Number(mc.monthly_expense) : 0,
                hospital_name: mc.hospital_name || null,
                hospital_location: mc.hospital_location || null,
                certificate_number: (mc.certificate_number || '').trim() || null,
                issuing_authority: mc.issuing_authority || null,
              }))
          : [],
      }
      const res = familyId
        ? await api.put(`/families/${familyId}`, payload)
        : await api.post('/families', payload)
      hydrateFamily(res.data)
      refreshSavedMembers(res.data.id)
      if (!silent) setMsg('Draft saved! Complete review and click Confirm & Proceed to run NAYANA AI assessment.')
      return res.data
    } catch (error) {
      setErr(error.response?.data?.detail || 'Could not save family draft.')
      return null
    } finally {
      setSaving(false)
    }
  }

  const handleUpload = async (file, docType, docNumber = '', hospitalName = '', medIdx = null) => {
    if (!file) return
    setErr('')
    const allowedExt = /\.(pdf|jpg|jpeg|png)$/i
    if (!allowedExt.test(file.name)) {
      setErr('Unsupported file type. Only PDF, JPG, and PNG files are allowed.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setErr('File exceeds the 5 MB size limit. Please choose a smaller file.')
      return
    }
    let fid = familyId
    if (!fid) {
      if (!isRcValid) {
        setErr(MANDATORY_RC_MSG)
        return
      }
      const saved = await saveDraft(true)
      if (!saved) return
      fid = saved.id
    }
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('family_id', fid)
      fd.append('doc_type', docType)
      if (docNumber) fd.append('doc_number', docNumber)
      if (hospitalName) fd.append('hospital_name', hospitalName)
      fd.append('file', file)
      const res = await api.post('/documents/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setDocuments((prev) => [res.data, ...prev])
      if (docType === 'medical_certificate' && medIdx !== null) {
        setForm((f) => ({
          ...f,
          medical_conditions: f.medical_conditions.map((mc, i) =>
            i === medIdx ? { ...mc, document_id: res.data.id, verification_status: 'PENDING_VERIFICATION' } : mc
          ),
        }))
      }
      setMsg(`Uploaded ${res.data.original_filename} (${docType.replaceAll('_', ' ')}) — status: PENDING_VERIFICATION.`)
    } catch (error) {
      setErr(error.response?.data?.detail || 'Document upload failed (PDF/JPG/PNG, max 5 MB).')
    } finally {
      setUploading(false)
    }
  }

  const handleDeleteDocument = async (docId) => {
    setErr('')
    try {
      await api.delete(`/documents/${docId}`)
      setDocuments((prev) => prev.filter((d) => d.id !== docId))
      setMsg('Uploaded document removed.')
    } catch (error) {
      setErr(error.response?.data?.detail || 'Could not remove document.')
    }
  }

  const handleConfirmAndAssess = async () => {
    const ok = await validateRationCardWithBackend()
    if (!ok) {
      setStep(3)
      return
    }
    setSaving(true)
    setErr('')
    setMsg('')
    try {
      const saved = await saveDraft(true)
      if (!saved) return
      const res = await api.post(`/families/${saved.id}/confirm`)
      hydrateFamily(res.data)
      setMsg(`Confirmed (v${res.data.application_version})! NAYANA AI assessment completed. Official government verification remains PENDING until reviewed by an officer.`)
    } catch (error) {
      setErr(error.response?.data?.detail || 'Confirmation failed.')
    } finally {
      setSaving(false)
    }
  }

  const navigateToStep = async (target) => {
    setErr('')
    // Block bypassing mandatory Ration Card validation to reach Steps 4, 5, or 6
    if (target >= 4 && !isRcValid) {
      setStep(3)
      setRcTouched(true)
      setRcError(rcClientError)
      setErr(rcClientError)
      return
    }
    if (step === 3 && target > 3) {
      const ok = await validateRationCardWithBackend()
      if (!ok) return
    }
    if (step === 5 && target === 6) {
      await saveDraft(true)
    }
    setStep(target)
  }

  const goNext = async () => {
    if (step === 3) {
      const ok = await validateRationCardWithBackend()
      if (!ok) return
      await saveDraft(true)
    }
    if (step === 5) {
      const saved = await saveDraft(true)
      if (!saved) return
    }
    setStep((s) => Math.min(6, s + 1))
  }

  const incomeCertDocs = documents.filter((d) => d.doc_type === 'income_certificate')
  const rationDocs = documents.filter((d) => d.doc_type === 'ration_card')

  if (loading) return <LoadingState message="Loading West Godavari registration portal..." />

  return (
    <div>
      <PageHeader
        title="Family Registration & Document Verification"
        subtitle={
          familyCode
            ? `Household ID: ${familyCode} • Version v${version} • ${confirmed ? 'Confirmed by Citizen' : 'Draft — Awaiting Final Confirmation'}`
            : 'West Godavari District, Andhra Pradesh — 5-step registration + mandatory final confirmation'
        }
      />

      {/* Progress Stepper */}
      <div className="card p-4 mb-6 overflow-x-auto">
        <div className="flex items-center justify-between min-w-[620px] gap-2">
          {STEPS.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => navigateToStep(st.id)}
              className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition flex-1 justify-center ${
                step === st.id
                  ? 'bg-amber-500 text-white shadow-sm'
                  : step > st.id
                    ? 'bg-amber-100 text-amber-900'
                    : 'bg-slate-100 text-slate-600 hover:bg-amber-50'
              }`}
            >
              <span className={`h-5 w-5 rounded-full flex items-center justify-center text-[11px] font-bold ${step === st.id ? 'bg-white text-amber-600' : 'bg-white/90 text-navy-900'}`}>
                {step > st.id ? '✓' : st.id}
              </span>
              <span className="truncate">{st.label}</span>
            </button>
          ))}
        </div>
      </div>

      {msg && <Alert type="success" className="mb-4">{msg}</Alert>}
      {err && <Alert type="error" className="mb-4">{err}</Alert>}

      <div className="card p-6 sm:p-8">
        {/* STEP 1 */}
        {step === 1 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-bold text-navy-900">Step 1: Basic Family &amp; West Godavari Location Details</h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">
                <div><label className="label-text" htmlFor="s1-name">Head of Family Name</label><input id="s1-name" className="input-field" value={form.head_name} onChange={(e) => setForm({ ...form, head_name: e.target.value })} /></div>
                <div><label className="label-text" htmlFor="s1-age">Age</label><input id="s1-age" type="number" min="18" max="120" className="input-field" value={form.head_age} onChange={(e) => setForm({ ...form, head_age: e.target.value })} /></div>
                <div>
                  <label className="label-text" htmlFor="s1-gen">Gender</label>
                  <select id="s1-gen" className="input-field" value={form.head_gender} onChange={(e) => setForm({ ...form, head_gender: e.target.value })}>
                    <option>Female</option><option>Male</option><option>Other</option>
                  </select>
                </div>
                <div><label className="label-text" htmlFor="s1-mob">Mobile Number</label><input id="s1-mob" className="input-field" value={form.mobile_number} onChange={(e) => setForm({ ...form, mobile_number: e.target.value })} /></div>
                <div><label className="label-text" htmlFor="s1-size">Total Family Members</label><input id="s1-size" type="number" min="1" max="25" className="input-field" value={form.family_size} onChange={(e) => setForm({ ...form, family_size: e.target.value })} /></div>
                <div><label className="label-text" htmlFor="s1-st">State</label><input id="s1-st" readOnly className="input-field bg-slate-50" value={form.state} /></div>
                <div><label className="label-text" htmlFor="s1-dist">District</label><input id="s1-dist" readOnly className="input-field bg-slate-50" value={form.district} /></div>
                <div>
                  <label className="label-text" htmlFor="s1-mnd">Mandal (20 Official Mandals)</label>
                  <select id="s1-mnd" className="input-field" value={form.mandal} onChange={(e) => handleMandalChange(e.target.value)}>
                    {mandals.map((m) => <option key={m.mandal} value={m.mandal}>{m.mandal} ({m.revenue_division})</option>)}
                  </select>
                </div>
                <div>
                  <label className="label-text" htmlFor="s1-vil">Village / Town</label>
                  <select id="s1-vil" className="input-field" value={form.village_or_town} onChange={(e) => setForm({ ...form, village_or_town: e.target.value })}>
                    {(selectedMandalObj?.villages || [form.village_or_town]).map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                </div>
                <div><label className="label-text" htmlFor="s1-muni">Municipality / Nagar Panchayat</label><input id="s1-muni" className="input-field bg-slate-50" placeholder="Rural / Gram Panchayat" value={form.municipality} onChange={(e) => setForm({ ...form, municipality: e.target.value })} /></div>
                <div><label className="label-text" htmlFor="s1-pin">PIN Code</label><input id="s1-pin" className="input-field" value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value })} /></div>
                <div className="sm:col-span-2 lg:col-span-3"><label className="label-text" htmlFor="s1-addr">Complete Residential Address</label><textarea id="s1-addr" rows={2} className="input-field" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
              </div>
            </div>

            {/* Registered Household Members List (feeds Step 5 Affected Member dropdown) */}
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-navy-900 flex items-center gap-1.5">
                    <Users className="h-4 w-4 text-amber-600" /> Household Members (Linked to Step 5 Medical Records)
                  </h3>
                  <p className="text-xs text-slate-500">Add family members here so they appear in the Step 5 Affected Member selector.</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      members: [
                        ...f.members,
                        { name: '', relationship_to_head: 'Spouse', age: 30, gender: 'Female', is_dependent: true, has_disability: false, employment_status: 'none' },
                      ],
                    }))
                  }
                  className="btn-secondary text-xs py-1.5"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Member
                </button>
              </div>
              {form.members.length === 0 ? (
                <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3">
                  No additional members added yet. Head of Family ({form.head_name || 'you'}) is added automatically when saving.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {form.members.map((m, idx) => (
                    <div key={idx} className="rounded-xl bg-slate-50 border border-slate-200 p-3 grid sm:grid-cols-12 gap-2.5 items-end text-xs">
                      <div className="sm:col-span-4"><label className="label-text text-[10px]">Full Name</label><input className="input-field py-1.5 text-xs" value={m.name} onChange={(e) => setForm((f) => ({ ...f, members: f.members.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)) }))} /></div>
                      <div className="sm:col-span-3">
                        <label className="label-text text-[10px]">Relationship</label>
                        <select className="input-field py-1.5 text-xs" value={m.relationship_to_head} onChange={(e) => setForm((f) => ({ ...f, members: f.members.map((x, i) => (i === idx ? { ...x, relationship_to_head: e.target.value } : x)) }))}>
                          <option>Head of Family</option><option>Spouse</option><option>Child</option><option>Parent</option><option>Sibling</option><option>Other</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2"><label className="label-text text-[10px]">Age</label><input type="number" min="0" max="120" className="input-field py-1.5 text-xs" value={m.age} onChange={(e) => setForm((f) => ({ ...f, members: f.members.map((x, i) => (i === idx ? { ...x, age: e.target.value } : x)) }))} /></div>
                      <div className="sm:col-span-2 flex items-center gap-1.5 pb-1.5">
                        <label className="inline-flex items-center gap-1"><input type="checkbox" checked={!!m.is_dependent} onChange={(e) => setForm((f) => ({ ...f, members: f.members.map((x, i) => (i === idx ? { ...x, is_dependent: e.target.checked } : x)) }))} /> Dependent</label>
                      </div>
                      <div className="sm:col-span-1 flex justify-end pb-1">
                        <button type="button" onClick={() => setForm((f) => ({ ...f, members: f.members.filter((_, i) => i !== idx) }))} className="text-rose-600 p-1 hover:bg-rose-50 rounded" aria-label="Remove member">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <div className="space-y-5">
            <h2 className="text-lg font-bold text-navy-900">Step 2: Family Financial, Dependency &amp; Housing Information</h2>
            <p className="text-xs text-slate-600">NAYANA evaluates total income relative to earning members, dependants, single-earner stress, housing, and existing benefits — never income alone.</p>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div><label className="label-text" htmlFor="s2-inc">Total Annual Family Income (INR)</label><input id="s2-inc" type="number" min="0" className="input-field" value={form.annual_income} onChange={(e) => setForm({ ...form, annual_income: e.target.value })} /></div>
              <div><label className="label-text" htmlFor="s2-earn">Number of Earning Members</label><input id="s2-earn" type="number" min="0" className="input-field" value={form.earning_members} onChange={(e) => setForm({ ...form, earning_members: e.target.value })} /></div>
              <div><label className="label-text" htmlFor="s2-dep">Number of Dependent Members</label><input id="s2-dep" type="number" min="0" className="input-field" value={form.dependents_count} onChange={(e) => setForm({ ...form, dependents_count: e.target.value })} /></div>
              <div><label className="label-text" htmlFor="s2-ch">Number of Children</label><input id="s2-ch" type="number" min="0" className="input-field" value={form.children_count} onChange={(e) => setForm({ ...form, children_count: e.target.value })} /></div>
              <div><label className="label-text" htmlFor="s2-eld">Number of Elderly Members (60+)</label><input id="s2-eld" type="number" min="0" className="input-field" value={form.elderly_dependents} onChange={(e) => setForm({ ...form, elderly_dependents: e.target.value })} /></div>
              <div>
                <label className="label-text" htmlFor="s2-emp">Employment Status</label>
                <select id="s2-emp" className="input-field" value={form.employment_status} onChange={(e) => setForm({ ...form, employment_status: e.target.value })}>
                  <option value="unemployed">Unemployed</option>
                  <option value="daily_wage">Daily Wage</option>
                  <option value="agricultural_labour">Agricultural Labour</option>
                  <option value="seasonal">Seasonal Worker</option>
                  <option value="small_farmer">Small / Marginal Farmer</option>
                  <option value="artisan">Artisan / Weaver / Fisherfolk</option>
                  <option value="informal">Informal Self-Employed</option>
                  <option value="salaried_low">Low-Income Salaried</option>
                  <option value="salaried_stable">Stable Salaried</option>
                </select>
              </div>
              <div><label className="label-text" htmlFor="s2-occ">Occupation</label><input id="s2-occ" className="input-field" placeholder="e.g., Electrician, Paddy Farm Worker" value={form.occupation} onChange={(e) => setForm({ ...form, occupation: e.target.value })} /></div>
              <div>
                <label className="label-text" htmlFor="s2-house">Housing Condition</label>
                <select id="s2-house" className="input-field" value={form.housing_condition} onChange={(e) => setForm({ ...form, housing_condition: e.target.value })}>
                  <option value="homeless">Homeless / Shelter</option>
                  <option value="kutcha">Kutcha (Temporary)</option>
                  <option value="semi_pucca">Semi-Pucca</option>
                  <option value="pucca_rented">Pucca (Rented)</option>
                  <option value="pucca_owned">Pucca (Owned)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-5 text-xs font-medium text-navy-900">
              <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.single_earner} onChange={(e) => setForm({ ...form, single_earner: e.target.checked })} /> Only one earning member supports the family</label>
              <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.significant_responsibilities} onChange={(e) => setForm({ ...form, significant_responsibilities: e.target.checked })} /> Significant financial responsibilities (debt, care, education)</label>
              <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.sanitation_access} onChange={(e) => setForm({ ...form, sanitation_access: e.target.checked })} /> Improved sanitation available</label>
              <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.bank_account_linked} onChange={(e) => setForm({ ...form, bank_account_linked: e.target.checked })} /> DBT-linked bank account available</label>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <p className="label-text">Existing Government Welfare Benefits (Select any active)</p>
              <div className="flex flex-wrap gap-2">
                {BENEFIT_OPTIONS.map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => toggleBenefit(b)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold border transition ${
                      form.existing_benefits.includes(b)
                        ? 'bg-amber-500 text-white border-amber-500'
                        : 'bg-slate-50 text-navy-900 border-slate-200 hover:bg-amber-50'
                    }`}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: STRICTLY MANDATORY Ration Card Number + OPTIONAL Income Certificate */}
        {step === 3 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-bold text-navy-900">Step 3: Ration Card Verification &amp; Optional Income Certificate</h2>
              <p className="text-xs text-slate-600 mt-1">
                <strong>Ration Card Number</strong> is strictly mandatory to continue registration. Entering a number does not automatically verify authenticity — official verification is completed by an authorized welfare officer.
              </p>
            </div>

            {/* MANDATORY Ration Card Card */}
            <div className="rounded-xl border-2 border-amber-400 bg-amber-50/40 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-navy-900">
                  Ration Card Details <span className="text-rose-600 ml-1">* REQUIRED</span>
                </h3>
                <span className="rounded-full bg-rose-100 border border-rose-200 px-2.5 py-0.5 text-[10px] font-bold text-rose-800 uppercase">Mandatory</span>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="label-text" htmlFor="s3-rctype">Ration Card Type <span className="text-rose-600">*</span></label>
                  <select
                    id="s3-rctype"
                    className="input-field"
                    value={form.ration_card_type}
                    onChange={(e) => setForm({ ...form, has_ration_card: true, ration_card_type: e.target.value })}
                  >
                    <option value="white">White Ration Card / AP Rice Card</option>
                    <option value="pink">Pink Ration Card</option>
                    <option value="yellow">Yellow Ration Card</option>
                    <option value="annapurna">Annapurna Card</option>
                    <option value="other">Other Ration Card</option>
                  </select>
                </div>

                <div>
                  <label className="label-text" htmlFor="s3-rcnum">
                    Ration Card Number <span className="text-rose-600 font-bold">*</span>
                  </label>
                  <input
                    id="s3-rcnum"
                    required
                    aria-required="true"
                    aria-invalid={(rcTouched && !isRcValid) || !!rcError}
                    className={`input-field font-mono ${
                      (rcTouched && !isRcValid) || rcError
                        ? 'border-rose-500 ring-2 ring-rose-100 bg-rose-50/30'
                        : isRcValid
                          ? 'border-emerald-500'
                          : ''
                    }`}
                    placeholder="e.g., WAP-WG-2026-0001"
                    value={form.ration_card_number}
                    onBlur={() => setRcTouched(true)}
                    onChange={(e) => {
                      setForm({ ...form, has_ration_card: true, ration_card_number: e.target.value })
                      setRcError('')
                      setErr('')
                    }}
                  />
                  {((rcTouched && !isRcValid) || rcError) && (
                    <p role="alert" className="mt-1.5 text-xs font-semibold text-rose-600">
                      {rcError || rcClientError}
                    </p>
                  )}
                  {isRcValid && !rcError && (
                    <p className="mt-1.5 text-xs font-semibold text-emerald-700">
                      Format looks valid. Official verification remains pending officer review.
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-dashed border-amber-400 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs">
                  <strong className="text-navy-900">Upload Ration Card Copy (Recommended)</strong>
                  <p className="text-slate-500">PDF, JPG, or PNG (max 5 MB).</p>
                </div>
                <label className="btn-secondary text-xs cursor-pointer shrink-0">
                  <Upload className="h-3.5 w-3.5" /> {uploading ? 'Uploading...' : 'Choose File'}
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    className="sr-only"
                    onChange={(e) => {
                      handleUpload(e.target.files?.[0], 'ration_card', rcTrimmed)
                      e.target.value = ''
                    }}
                  />
                </label>
              </div>

              {rationDocs.length > 0 && (
                <div className="space-y-2">
                  {rationDocs.map((d) => (
                    <div key={d.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                      <span className="truncate font-semibold text-navy-900 flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5 text-amber-600 shrink-0" /> {d.original_filename}
                      </span>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={d.verification_status} />
                        {d.verification_status !== 'verified' && (
                          <button type="button" onClick={() => handleDeleteDocument(d.id)} className="text-rose-600 hover:underline text-[11px] font-semibold">Remove</button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* OPTIONAL Income Certificate Section */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h3 className="text-sm font-bold text-navy-900">Income Certificate Details <span className="text-slate-500 font-semibold">(Optional)</span></h3>
                  <p className="text-xs text-slate-600">You may continue to the next step without entering an Income Certificate Number or uploading a certificate.</p>
                </div>
                <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[10px] font-bold text-slate-700 uppercase">Optional</span>
              </div>

              <div>
                <label className="label-text" htmlFor="s3-icnum">Income Certificate Number <span className="text-slate-400 font-normal normal-case">(Optional)</span></label>
                <input
                  id="s3-icnum"
                  className="input-field font-mono"
                  placeholder="Optional — e.g., IC-WG-2026-0001"
                  value={form.income_certificate_number}
                  onChange={(e) => setForm({ ...form, income_certificate_number: e.target.value })}
                />
              </div>

              <div className="rounded-lg border border-dashed border-slate-300 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs">
                  <strong className="text-navy-900">Upload Income Certificate <span className="text-slate-500 font-normal">(Optional)</span></strong>
                  <p className="text-slate-500">Accepted formats: PDF, JPG, PNG (max 5 MB). You can remove or replace it anytime before verification.</p>
                </div>
                <label className="btn-secondary text-xs cursor-pointer shrink-0">
                  <Upload className="h-3.5 w-3.5" /> {uploading ? 'Uploading...' : incomeCertDocs.length > 0 ? 'Replace File' : 'Upload Optional File'}
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    className="sr-only"
                    onChange={(e) => {
                      handleUpload(e.target.files?.[0], 'income_certificate', form.income_certificate_number)
                      e.target.value = ''
                    }}
                  />
                </label>
              </div>

              {incomeCertDocs.length > 0 && (
                <div className="space-y-2">
                  {incomeCertDocs.map((d) => (
                    <div key={d.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                      <span className="truncate font-semibold text-navy-900 flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5 text-blue-600 shrink-0" /> {d.original_filename}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <StatusBadge status={d.verification_status} />
                        {d.verification_status !== 'verified' && (
                          <button type="button" onClick={() => handleDeleteDocument(d.id)} className="inline-flex items-center gap-1 text-rose-600 hover:bg-rose-50 rounded px-2 py-1 text-[11px] font-semibold">
                            <X className="h-3 w-3" /> Remove
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 4: PwBD & UDID */}
        {step === 4 && (
          <div className="space-y-5">
            <h2 className="text-lg font-bold text-navy-900">Step 4: Person with Benchmark Disability (PwBD) &amp; UDID Details</h2>
            <div>
              <p className="text-sm font-semibold text-navy-900 mb-2">
                Does any member of your family have a disability (PwBD)?
              </p>
              <div className="flex gap-3">
                <button type="button" onClick={() => setForm({ ...form, has_disability: true, disability_severity: 'moderate' })} className={form.has_disability ? 'btn-primary text-xs' : 'btn-secondary text-xs'}>Yes</button>
                <button type="button" onClick={() => setForm({ ...form, has_disability: false, disability_severity: 'none', pwd_details: [] })} className={!form.has_disability ? 'btn-primary text-xs' : 'btn-secondary text-xs'}>No</button>
              </div>
            </div>

            {form.has_disability && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-slate-600">Add each affected family member separately across all 5 official PwBD categories.</p>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        pwd_details: [
                          ...f.pwd_details,
                          {
                            member_name: '',
                            disability_category: pwbdCats[0]?.label || 'Category 1: Blindness and Low Vision',
                            specific_disability_type: pwbdCats[0]?.types?.[0] || 'Low Vision',
                            udid_number: '',
                            disability_percentage: 50,
                            certificate_number: '',
                          },
                        ],
                      }))
                    }
                    className="btn-secondary text-xs py-1.5"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add PwBD Member
                  </button>
                </div>

                {form.pwd_details.map((p, idx) => {
                  const catObj = pwbdCats.find((c) => c.label === p.disability_category)
                  return (
                    <div key={idx} className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-bold text-amber-800">PwBD Member #{idx + 1}</span>
                        <button type="button" onClick={() => setForm((f) => ({ ...f, pwd_details: f.pwd_details.filter((_, i) => i !== idx) }))} className="text-rose-600 text-xs flex items-center gap-1">
                          <Trash2 className="h-3.5 w-3.5" /> Remove
                        </button>
                      </div>
                      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                        <div><label className="label-text">Member Name</label><input className="input-field py-2" value={p.member_name} onChange={(e) => setForm((f) => ({ ...f, pwd_details: f.pwd_details.map((x, i) => (i === idx ? { ...x, member_name: e.target.value } : x)) }))} /></div>
                        <div>
                          <label className="label-text">PwBD Category (1–5)</label>
                          <select
                            className="input-field py-2"
                            value={p.disability_category}
                            onChange={(e) => {
                              const newCat = pwbdCats.find((c) => c.label === e.target.value)
                              setForm((f) => ({
                                ...f,
                                pwd_details: f.pwd_details.map((x, i) =>
                                  i === idx ? { ...x, disability_category: e.target.value, specific_disability_type: newCat?.types?.[0] || '' } : x
                                ),
                              }))
                            }}
                          >
                            {pwbdCats.map((c) => <option key={c.id} value={c.label}>{c.label}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="label-text">Specific Disability Type</label>
                          <select className="input-field py-2" value={p.specific_disability_type} onChange={(e) => setForm((f) => ({ ...f, pwd_details: f.pwd_details.map((x, i) => (i === idx ? { ...x, specific_disability_type: e.target.value } : x)) }))}>
                            {(catObj?.types || [p.specific_disability_type]).map((t) => <option key={t} value={t}>{t}</option>)}
                          </select>
                        </div>
                        <div><label className="label-text">UDID Number</label><input className="input-field py-2 font-mono" placeholder="APWG00000001" value={p.udid_number} onChange={(e) => setForm((f) => ({ ...f, pwd_details: f.pwd_details.map((x, i) => (i === idx ? { ...x, udid_number: e.target.value } : x)) }))} /></div>
                        <div><label className="label-text">Disability %</label><input type="number" min="1" max="100" className="input-field py-2" value={p.disability_percentage} onChange={(e) => setForm((f) => ({ ...f, pwd_details: f.pwd_details.map((x, i) => (i === idx ? { ...x, disability_percentage: e.target.value } : x)) }))} /></div>
                        <div><label className="label-text">Certificate Number</label><input className="input-field py-2 font-mono" value={p.certificate_number} onChange={(e) => setForm((f) => ({ ...f, pwd_details: f.pwd_details.map((x, i) => (i === idx ? { ...x, certificate_number: e.target.value } : x)) }))} /></div>
                      </div>
                    </div>
                  )
                })}

                <div className="rounded-xl border border-dashed border-amber-400 bg-amber-50/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs"><strong className="text-navy-900">Upload UDID Card / Disability Certificate</strong><p className="text-slate-600">PDF, JPG, or PNG (max 5 MB).</p></div>
                  <label className="btn-primary text-xs cursor-pointer shrink-0">
                    <Upload className="h-3.5 w-3.5" /> {uploading ? 'Uploading...' : 'Upload UDID Card'}
                    <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="sr-only" onChange={(e) => { handleUpload(e.target.files?.[0], 'udid_card', form.pwd_details[0]?.udid_number); e.target.value = '' }} />
                  </label>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 5: Medical Vulnerability, Cascading Hospital Directory & Saved Family Members */}
        {step === 5 && (
          <div className="space-y-5">
            <h2 className="text-lg font-bold text-navy-900">Step 5: Medical Vulnerability &amp; Supporting Documents</h2>
            <div>
              <p className="text-sm font-semibold text-navy-900 mb-2">
                Does any member of your family have a medical problem, ongoing health condition, or require regular treatment?
              </p>
              <div className="flex gap-3">
                <button type="button" onClick={() => setForm({ ...form, has_medical_condition: true })} className={form.has_medical_condition ? 'btn-primary text-xs' : 'btn-secondary text-xs'}>Yes</button>
                <button type="button" onClick={() => setForm({ ...form, has_medical_condition: false, medical_conditions: [], monthly_medical_expenses: 0 })} className={!form.has_medical_condition ? 'btn-primary text-xs' : 'btn-secondary text-xs'}>No</button>
              </div>
            </div>

            {form.has_medical_condition && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <label className="label-text mb-0" htmlFor="s5-mexp">Total Approx. Monthly Medical Expense (INR)</label>
                    <input id="s5-mexp" type="number" min="0" className="input-field w-52 mt-1" value={form.monthly_medical_expenses} onChange={(e) => setForm({ ...form, monthly_medical_expenses: e.target.value })} />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        medical_conditions: [
                          ...f.medical_conditions,
                          {
                            id: null,
                            family_member_id: savedMembers[0]?.id || '',
                            member_name: savedMembers[0]?.name || f.head_name || '',
                            condition_name: '',
                            medical_details: '',
                            treatment_ongoing: true,
                            long_term_required: true,
                            monthly_expense: 3000,
                            hospital_id: '',
                            hospital_name: '',
                            hospital_location: '',
                            certificate_number: '',
                            issuing_authority: '',
                            document_id: null,
                            verification_status: 'NOT_SUBMITTED',
                          },
                        ],
                      }))
                    }
                    className="btn-secondary text-xs py-1.5"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Medical Condition
                  </button>
                </div>

                {form.medical_conditions.map((mc, idx) => (
                  <div key={idx} className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-navy-900">Medical Record #{idx + 1}</span>
                        <MedStatusBadge status={mc.verification_status} />
                      </div>
                      <button type="button" onClick={() => setForm((f) => ({ ...f, medical_conditions: f.medical_conditions.filter((_, i) => i !== idx) }))} className="text-rose-600 flex items-center gap-1 font-semibold">
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </div>

                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {/* Affected Member linked directly to saved family_members */}
                      <div>
                        <label className="label-text">Affected Member <span className="text-rose-600">*</span></label>
                        {savedMembers.length > 0 ? (
                          <select
                            className="input-field py-2 text-xs"
                            value={mc.family_member_id || ''}
                            onChange={(e) => {
                              const mid = Number(e.target.value)
                              const chosen = savedMembers.find((m) => m.id === mid)
                              setForm((f) => ({
                                ...f,
                                medical_conditions: f.medical_conditions.map((x, i) =>
                                  i === idx ? { ...x, family_member_id: mid, member_name: chosen?.name || x.member_name } : x
                                ),
                              }))
                            }}
                          >
                            <option value="">-- Select Saved Family Member --</option>
                            {savedMembers.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name} ({m.relationship_to_head}, {m.age} yrs)
                              </option>
                            ))}
                          </select>
                        ) : (
                          <div className="space-y-1">
                            <input
                              className="input-field py-2 text-xs"
                              placeholder="Save Step 1 first to link member ID"
                              value={mc.member_name}
                              onChange={(e) => setForm((f) => ({ ...f, medical_conditions: f.medical_conditions.map((x, i) => (i === idx ? { ...x, member_name: e.target.value } : x)) }))}
                            />
                            <p className="text-[10px] text-amber-700">Tip: Click &ldquo;Save Draft&rdquo; to generate selectable family member IDs.</p>
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="label-text">Medical Condition <span className="text-rose-600">*</span></label>
                        <input className="input-field py-2 text-xs" placeholder="e.g., Dialysis, Cardiac Care" value={mc.condition_name} onChange={(e) => setForm((f) => ({ ...f, medical_conditions: f.medical_conditions.map((x, i) => (i === idx ? { ...x, condition_name: e.target.value } : x)) }))} />
                      </div>

                      <div>
                        <label className="label-text">Monthly Medical Expense (INR)</label>
                        <input type="number" min="0" className="input-field py-2 text-xs" value={mc.monthly_expense} onChange={(e) => setForm((f) => ({ ...f, medical_conditions: f.medical_conditions.map((x, i) => (i === idx ? { ...x, monthly_expense: e.target.value } : x)) }))} />
                      </div>

                      {/* Cascading DB-Driven Government Hospital Directory */}
                      <HospitalCascadePicker
                        value={mc}
                        allHospitals={hospitals}
                        mandals={mandals}
                        onSelect={(h) =>
                          setForm((f) => ({
                            ...f,
                            medical_conditions: f.medical_conditions.map((x, i) =>
                              i === idx
                                ? {
                                    ...x,
                                    hospital_id: h.id,
                                    hospital_name: h.name,
                                    hospital_location: `${h.location || h.mandal}, West Godavari, AP`,
                                    issuing_authority: h.authority,
                                  }
                                : x
                            ),
                          }))
                        }
                      />

                      <div>
                        <label className="label-text">Hospital Location</label>
                        <input className="input-field py-2 text-xs bg-white" placeholder="Auto-filled on hospital selection" value={mc.hospital_location || ''} onChange={(e) => setForm((f) => ({ ...f, medical_conditions: f.medical_conditions.map((x, i) => (i === idx ? { ...x, hospital_location: e.target.value } : x)) }))} />
                      </div>

                      <div>
                        <label className="label-text">Medical Certificate Number <span className="text-rose-600">*</span></label>
                        <div className="flex gap-1.5">
                          <input
                            className="input-field py-2 text-xs font-mono flex-1"
                            required
                            placeholder="e.g., MED-DEMO-1001"
                            value={mc.certificate_number || ''}
                            onChange={(e) => setForm((f) => ({ ...f, medical_conditions: f.medical_conditions.map((x, i) => (i === idx ? { ...x, certificate_number: e.target.value, verification_status: e.target.value.trim() ? 'PENDING_VERIFICATION' : 'NOT_SUBMITTED' } : x)) }))}
                          />
                          <button
                            type="button"
                            disabled={certCheckingIdx === idx}
                            onClick={() => checkMedicalCertNumber(idx, mc.certificate_number, mc.member_name)}
                            className="btn-secondary text-[11px] py-2 px-2.5 whitespace-nowrap"
                          >
                            {certCheckingIdx === idx ? 'Checking...' : 'Check No.'}
                          </button>
                        </div>
                        <p className="text-[10px] text-slate-500 mt-1">Demo Database Verification — PDF/image upload is optional.</p>
                        {certCheckByIdx[idx] && (
                          <div className={`mt-1.5 rounded-lg border px-2.5 py-2 text-[11px] ${
                            certCheckByIdx[idx].matching_result === 'Matched – Awaiting Officer Approval'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : certCheckByIdx[idx].matching_result === 'Mismatch' || certCheckByIdx[idx].matching_result === 'Certificate Number Not Found'
                                ? 'bg-rose-50 border-rose-200 text-rose-800'
                                : 'bg-amber-50 border-amber-200 text-amber-800'
                          }`}>
                            <p className="font-bold">{certCheckByIdx[idx].matching_result}</p>
                            {certCheckByIdx[idx].record && (
                              <p className="mt-0.5 text-[10px]">
                                Patient: <strong>{certCheckByIdx[idx].record.patient_name}</strong> &bull; {certCheckByIdx[idx].record.hospital_name} &bull; {certCheckByIdx[idx].record.doctor_name} &bull; Issued: {certCheckByIdx[idx].record.issue_date}
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-end">
                        <label className="btn-secondary text-xs cursor-pointer w-full py-2">
                          <Upload className="h-3.5 w-3.5" /> {uploading ? 'Uploading...' : 'Upload Document (Optional)'}
                          <input
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png"
                            className="sr-only"
                            onChange={(e) => {
                              handleUpload(e.target.files?.[0], 'medical_certificate', mc.certificate_number, mc.hospital_name, idx)
                              e.target.value = ''
                            }}
                          />
                        </label>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-5 pt-1">
                      <label className="inline-flex items-center gap-2"><input type="checkbox" checked={!!mc.treatment_ongoing} onChange={(e) => setForm((f) => ({ ...f, medical_conditions: f.medical_conditions.map((x, i) => (i === idx ? { ...x, treatment_ongoing: e.target.checked } : x)) }))} /> Ongoing treatment</label>
                      <label className="inline-flex items-center gap-2"><input type="checkbox" checked={!!mc.long_term_required} onChange={(e) => setForm((f) => ({ ...f, medical_conditions: f.medical_conditions.map((x, i) => (i === idx ? { ...x, long_term_required: e.target.checked } : x)) }))} /> Long-term treatment required</label>
                    </div>
                  </div>
                ))}

                <Alert type="warning" className="text-xs">
                  Newly entered certificate numbers or uploaded files remain <strong>PENDING_VERIFICATION</strong>. Only an authorized Government Revenue / Welfare Officer can mark a certificate <strong>VERIFIED</strong> or <strong>REJECTED</strong>.
                </Alert>
              </div>
            )}

            {documents.length > 0 && (
              <div className="pt-3 border-t border-slate-200">
                <h3 className="text-xs font-bold uppercase tracking-wide text-navy-900 mb-2">Uploaded Documents ({documents.length})</h3>
                <div className="space-y-2">
                  {documents.map((d) => (
                    <div key={d.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="h-4 w-4 text-amber-600 shrink-0" />
                        <div className="min-w-0">
                          <p className="font-semibold text-navy-900 truncate">{d.original_filename}</p>
                          <p className="text-slate-500 capitalize">{d.doc_type.replaceAll('_', ' ')} {d.doc_number ? `• #${d.doc_number}` : ''}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={d.verification_status} />
                        {d.verification_status !== 'verified' && (
                          <button type="button" onClick={() => handleDeleteDocument(d.id)} className="text-rose-600 hover:underline text-[11px] font-semibold">Remove</button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 6: MANDATORY FINAL REVIEW & CONFIRMATION */}
        {step === 6 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-bold text-navy-900">Step 6: Final Review &amp; Citizen Confirmation</h2>
              <p className="text-xs text-slate-600">
                AI vulnerability assessment will <strong>only</strong> run after you verify every detail below and explicitly click <strong>Confirm and Proceed</strong>.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-1">
                <p className="font-bold text-amber-800 uppercase">Basic &amp; Location</p>
                <p><strong>Head:</strong> {form.head_name} ({form.head_age}, {form.head_gender})</p>
                <p><strong>Mobile:</strong> {form.mobile_number}</p>
                <p><strong>Location:</strong> {form.village_or_town}, {form.mandal} Mandal</p>
                <p><strong>District:</strong> West Godavari, Andhra Pradesh ({form.pincode})</p>
                <p><strong>Family Members Saved:</strong> {savedMembers.length || form.family_size}</p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-1">
                <p className="font-bold text-amber-800 uppercase">Financial &amp; Burden</p>
                <p><strong>Annual Income:</strong> {formatINR(form.annual_income)}</p>
                <p><strong>Earners / Dependents:</strong> {form.earning_members} / {form.dependents_count}</p>
                <p><strong>Single Earner:</strong> {form.single_earner ? 'Yes' : 'No'}</p>
                <p><strong>Employment:</strong> {form.employment_status}</p>
                <p><strong>Housing:</strong> {form.housing_condition}</p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-1">
                <p className="font-bold text-amber-800 uppercase">Cards, PwBD &amp; Medical</p>
                <p><strong>Ration Card:</strong> {form.ration_card_type.toUpperCase()} (<span className="font-mono">{form.ration_card_number}</span>)</p>
                <p><strong>Income Cert (Optional):</strong> {form.income_certificate_number || 'Not provided'}</p>
                <p><strong>PwBD Members:</strong> {form.has_disability ? form.pwd_details.length : 'None'}</p>
                <p><strong>Medical Records:</strong> {form.has_medical_condition ? form.medical_conditions.length : 'None'}</p>
                <p><strong>Uploaded Docs:</strong> {documents.length} file(s)</p>
              </div>
            </div>

            <div className="rounded-2xl border-2 border-amber-400 bg-amber-50/60 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-base font-bold text-navy-900">Are all the details provided by you correct?</p>
                <p className="text-xs text-slate-600 mt-0.5">
                  {confirmed
                    ? `Confirmed on ${new Date(confirmedAt).toLocaleString()} (v${version}). Editing details resets confirmation.`
                    : 'Clicking Confirm saves your confirmation timestamp & triggers NAYANA multidimensional vulnerability analysis.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5 shrink-0">
                <button type="button" onClick={() => setStep(1)} className="btn-secondary text-xs">
                  <Edit3 className="h-4 w-4" /> Edit Details
                </button>
                <button type="button" disabled={saving || !isRcValid} onClick={handleConfirmAndAssess} className="btn-primary text-xs">
                  <CheckCircle2 className="h-4 w-4" /> {saving ? 'Assessing...' : 'Confirm and Proceed'}
                </button>
              </div>
            </div>

            {confirmed && assessment && (
              <div className="card p-6 border-2 border-emerald-300 bg-emerald-50/30 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase text-emerald-700 flex items-center gap-1.5">
                      <BrainCircuit className="h-4 w-4" /> NAYANA AI Assessment Completed (Post-Confirmation)
                    </p>
                    <p className="text-3xl font-extrabold text-navy-900 mt-1">{assessment.total_score.toFixed(1)} / 100</p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <StatusBadge status={assessment.priority_tier} />
                    <span className="text-[11px] font-semibold text-amber-800 flex items-center gap-1">
                      <ShieldAlert className="h-3.5 w-3.5" /> Govt. Verification: PENDING
                    </span>
                  </div>
                </div>
                <p className="text-xs text-navy-900">{assessment.explanation_summary}</p>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {assessment.factors.map((f) => (
                    <div key={f.factor_key} className="bg-white rounded-xl border border-emerald-200 p-3 text-xs">
                      <div className="flex justify-between font-semibold mb-1">
                        <span>{f.factor_label}</span>
                        <span className="text-amber-700">+{f.weighted_contribution.toFixed(1)} pts</span>
                      </div>
                      <VulnerabilityBar score={f.normalized_score} />
                    </div>
                  ))}
                </div>
                <div className="flex justify-end">
                  <Link to="/citizen/apply" className="btn-primary text-xs">Proceed to Apply for Suitable Schemes →</Link>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Navigation Footer */}
        <div className="mt-8 pt-5 border-t border-slate-200 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="btn-secondary text-xs"
          >
            <ChevronLeft className="h-4 w-4" /> Previous Step
          </button>
          <div className="flex gap-2">
            {step < 6 && (
              <>
                <button
                  type="button"
                  disabled={saving || (step === 3 && !isRcValid)}
                  onClick={() => saveDraft(false)}
                  className="btn-secondary text-xs"
                >
                  {saving ? 'Saving...' : 'Save Draft'}
                </button>
                <button
                  type="button"
                  disabled={saving || validatingRc || (step === 3 && !isRcValid)}
                  onClick={goNext}
                  className="btn-primary text-xs"
                >
                  {validatingRc ? 'Validating...' : 'Next Step'} <ChevronRight className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

import { useEffect, useState } from 'react'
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

export function FamilyRegistration() {
  const { user } = useAuth()
  const [step, setStep] = useState(1)
  const [mandals, setMandals] = useState([])
  const [hospitals, setHospitals] = useState([])
  const [pwbdCats, setPwbdCats] = useState([])

  const [familyId, setFamilyId] = useState(null)
  const [familyCode, setFamilyCode] = useState(null)
  const [documents, setDocuments] = useState([])
  const [assessment, setAssessment] = useState(null)
  const [confirmed, setConfirmed] = useState(false)
  const [confirmedAt, setConfirmedAt] = useState(null)
  const [version, setVersion] = useState(1)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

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
      has_ration_card: !!f.has_ration_card,
      ration_card_type: f.ration_card_type || 'none',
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
        if (fams.data.length > 0) hydrateFamily(fams.data[0])
      })
      .finally(() => setLoading(false))
  }, [])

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

  const saveDraft = async (silent = false) => {
    setSaving(true)
    setErr('')
    if (!silent) setMsg('')
    try {
      const payload = {
        ...form,
        head_age: form.head_age ? Number(form.head_age) : null,
        family_size: form.family_size ? Number(form.family_size) : null,
        annual_income: form.annual_income === '' ? null : Number(form.annual_income),
        earning_members: Number(form.earning_members || 0),
        dependents_count: Number(form.dependents_count || 0),
        children_count: Number(form.children_count || 0),
        elderly_dependents: Number(form.elderly_dependents || 0),
        monthly_medical_expenses: Number(form.monthly_medical_expenses || 0),
        annual_medical_expenses: Number(form.monthly_medical_expenses || 0) * 12,
        pwd_details: form.has_disability
          ? form.pwd_details.filter((p) => p.member_name.trim()).map((p) => ({
              ...p,
              disability_percentage: p.disability_percentage ? Number(p.disability_percentage) : null,
            }))
          : [],
        medical_conditions: form.has_medical_condition
          ? form.medical_conditions.filter((mc) => mc.member_name.trim() && mc.condition_name.trim()).map((mc) => ({
              ...mc,
              monthly_expense: mc.monthly_expense ? Number(mc.monthly_expense) : 0,
            }))
          : [],
      }
      const res = familyId
        ? await api.put(`/families/${familyId}`, payload)
        : await api.post('/families', payload)
      hydrateFamily(res.data)
      if (!silent) setMsg('Draft saved! Complete review and click Confirm & Proceed to run NAYANA AI assessment.')
      return res.data
    } catch (error) {
      setErr(error.response?.data?.detail || 'Could not save family draft.')
      return null
    } finally {
      setSaving(false)
    }
  }

  const handleUpload = async (file, docType, docNumber = '', hospitalName = '') => {
    if (!file) return
    setErr('')
    let fid = familyId
    if (!fid) {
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
      setMsg(`Uploaded ${res.data.original_filename} (${docType.replaceAll('_', ' ')}) — status: Pending officer verification.`)
    } catch (error) {
      setErr(error.response?.data?.detail || 'Document upload failed (PDF/JPG/PNG, max 5 MB).')
    } finally {
      setUploading(false)
    }
  }

  const handleConfirmAndAssess = async () => {
    setSaving(true)
    setErr('')
    setMsg('')
    try {
      const saved = await saveDraft(true)
      if (!saved) return
      const res = await api.post(`/families/${saved.id}/confirm`)
      hydrateFamily(res.data)
      setMsg(`Confirmed (v${res.data.application_version})! NAYANA AI assessment completed. Your official government verification status remains Pending until reviewed by an officer.`)
    } catch (error) {
      setErr(error.response?.data?.detail || 'Confirmation failed.')
    } finally {
      setSaving(false)
    }
  }

  const goNext = async () => {
    if (step === 5) await saveDraft(true)
    setStep((s) => Math.min(6, s + 1))
  }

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
          {STEPS.map((st, idx) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStep(st.id)}
              className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition flex-1 justify-center ${
                step === st.id
                  ? 'bg-amber-500 text-white shadow-sm'
                  : step > st.id
                    ? 'bg-brand-peach text-amber-800'
                    : 'bg-brand-cream text-brand-muted hover:bg-brand-peach/50'
              }`}
            >
              <span className={`h-5 w-5 rounded-full flex items-center justify-center text-[11px] font-bold ${step === st.id ? 'bg-white text-amber-600' : 'bg-white/80 text-brand-ink'}`}>
                {step > st.id ? '✓' : st.id}
              </span>
              <span className="truncate">{st.label}</span>
              {idx < STEPS.length - 1 && <span className="hidden" />}
            </button>
          ))}
        </div>
      </div>

      {msg && <Alert type="success" className="mb-4">{msg}</Alert>}
      {err && <Alert type="error" className="mb-4">{err}</Alert>}

      <div className="card p-6 sm:p-8">
        {/* STEP 1 */}
        {step === 1 && (
          <div className="space-y-5">
            <h2 className="text-lg font-bold text-brand-ink">Step 1: Basic Family &amp; West Godavari Location Details</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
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
              <div><label className="label-text" htmlFor="s1-st">State</label><input id="s1-st" readOnly className="input-field bg-brand-cream" value={form.state} /></div>
              <div><label className="label-text" htmlFor="s1-dist">District</label><input id="s1-dist" readOnly className="input-field bg-brand-cream" value={form.district} /></div>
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
              <div><label className="label-text" htmlFor="s1-muni">Municipality / Nagar Panchayat</label><input id="s1-muni" className="input-field bg-brand-cream" placeholder="Rural / Gram Panchayat" value={form.municipality} onChange={(e) => setForm({ ...form, municipality: e.target.value })} /></div>
              <div><label className="label-text" htmlFor="s1-pin">PIN Code</label><input id="s1-pin" className="input-field" value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value })} /></div>
              <div className="sm:col-span-2 lg:col-span-3"><label className="label-text" htmlFor="s1-addr">Complete Residential Address</label><textarea id="s1-addr" rows={2} className="input-field" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
            </div>
          </div>
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <div className="space-y-5">
            <h2 className="text-lg font-bold text-brand-ink">Step 2: Family Financial, Dependency &amp; Housing Information</h2>
            <p className="text-xs text-brand-muted">NAYANA evaluates total income relative to earning members, dependants, single-earner stress, housing, and existing benefits — never income alone.</p>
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

            <div className="flex flex-wrap gap-5 text-xs font-medium text-brand-ink">
              <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.single_earner} onChange={(e) => setForm({ ...form, single_earner: e.target.checked })} /> Only one earning member supports the family</label>
              <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.significant_responsibilities} onChange={(e) => setForm({ ...form, significant_responsibilities: e.target.checked })} /> Significant financial responsibilities (debt, care, education)</label>
              <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.sanitation_access} onChange={(e) => setForm({ ...form, sanitation_access: e.target.checked })} /> Improved sanitation available</label>
              <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.bank_account_linked} onChange={(e) => setForm({ ...form, bank_account_linked: e.target.checked })} /> DBT-linked bank account available</label>
            </div>

            <div className="pt-2 border-t border-amber-100">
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
                        : 'bg-brand-cream text-brand-ink border-amber-200 hover:bg-brand-peach'
                    }`}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: Ration Card / Income Certificate */}
        {step === 3 && (
          <div className="space-y-5">
            <h2 className="text-lg font-bold text-brand-ink">Step 3: Ration Card / Income Certificate Information</h2>
            <Alert type="info" className="text-xs">
              Having a <strong>Pink ration card</strong> or <strong>NO ration card</strong> will <strong>never</strong> make your family invisible to the vulnerability assessment. Families without ration cards may submit an Income Certificate for officer review.
            </Alert>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="label-text" htmlFor="s3-hasrc">Do you have a ration card?</label>
                <select
                  id="s3-hasrc"
                  className="input-field"
                  value={form.has_ration_card ? form.ration_card_type : 'none'}
                  onChange={(e) => {
                    const v = e.target.value
                    setForm({ ...form, has_ration_card: v !== 'none', ration_card_type: v })
                  }}
                >
                  <option value="white">White Ration Card / AP Rice Card</option>
                  <option value="pink">Pink Ration Card</option>
                  <option value="yellow">Yellow Ration Card</option>
                  <option value="annapurna">Annapurna Card</option>
                  <option value="other">Other Ration Card</option>
                  <option value="none">No Ration Card</option>
                </select>
              </div>

              {form.has_ration_card ? (
                <div>
                  <label className="label-text" htmlFor="s3-rcnum">Ration Card Number</label>
                  <input id="s3-rcnum" className="input-field font-mono" placeholder="e.g., WAP-WG-2026-0001" value={form.ration_card_number} onChange={(e) => setForm({ ...form, ration_card_number: e.target.value })} />
                </div>
              ) : (
                <div>
                  <label className="label-text" htmlFor="s3-icnum">Income Certificate Number</label>
                  <input id="s3-icnum" className="input-field font-mono" placeholder="e.g., IC-WG-2026-0001" value={form.income_certificate_number} onChange={(e) => setForm({ ...form, income_certificate_number: e.target.value })} />
                </div>
              )}
            </div>

            <div className="rounded-xl border border-dashed border-amber-400 bg-brand-cream p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-brand-ink flex items-center gap-2">
                  <Upload className="h-4 w-4 text-amber-600" />
                  Upload {form.has_ration_card ? 'Ration Card Copy' : 'Income Certificate'}
                </p>
                <p className="text-xs text-brand-muted mt-0.5">Accepted formats: PDF, JPG, PNG (max 5 MB). Stored securely for officer verification.</p>
              </div>
              <label className="btn-primary text-xs cursor-pointer shrink-0">
                {uploading ? 'Uploading...' : 'Choose File'}
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  className="sr-only"
                  onChange={(e) =>
                    handleUpload(
                      e.target.files?.[0],
                      form.has_ration_card ? 'ration_card' : 'income_certificate',
                      form.has_ration_card ? form.ration_card_number : form.income_certificate_number
                    )
                  }
                />
              </label>
            </div>
          </div>
        )}

        {/* STEP 4: PwBD & UDID */}
        {step === 4 && (
          <div className="space-y-5">
            <h2 className="text-lg font-bold text-brand-ink">Step 4: Person with Benchmark Disability (PwBD) &amp; UDID Details</h2>
            <div>
              <p className="text-sm font-semibold text-brand-ink mb-2">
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
                  <p className="text-xs text-brand-muted">Add each affected family member separately across all 5 official PwBD categories.</p>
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
                    <div key={idx} className="rounded-xl bg-brand-cream border border-amber-200 p-4 space-y-3">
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

                <div className="rounded-xl border border-dashed border-amber-400 bg-brand-cream p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs"><strong className="text-brand-ink">Upload UDID Card / Disability Certificate</strong><p className="text-brand-muted">PDF, JPG, or PNG (max 5 MB).</p></div>
                  <label className="btn-primary text-xs cursor-pointer shrink-0">
                    <Upload className="h-3.5 w-3.5" /> {uploading ? 'Uploading...' : 'Upload UDID Card'}
                    <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="sr-only" onChange={(e) => handleUpload(e.target.files?.[0], 'udid_card', form.pwd_details[0]?.udid_number)} />
                  </label>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 5: Medical Vulnerability & Certificate Upload */}
        {step === 5 && (
          <div className="space-y-5">
            <h2 className="text-lg font-bold text-brand-ink">Step 5: Medical Vulnerability &amp; Supporting Documents</h2>
            <div>
              <p className="text-sm font-semibold text-brand-ink mb-2">
                Does any member of your family have a medical problem, ongoing health condition, or require regular treatment?
              </p>
              <div className="flex gap-3">
                <button type="button" onClick={() => setForm({ ...form, has_medical_condition: true })} className={form.has_medical_condition ? 'btn-primary text-xs' : 'btn-secondary text-xs'}>Yes</button>
                <button type="button" onClick={() => setForm({ ...form, has_medical_condition: false, medical_conditions: [], monthly_medical_expenses: 0 })} className={!form.has_medical_condition ? 'btn-primary text-xs' : 'btn-secondary text-xs'}>No</button>
              </div>
            </div>

            {form.has_medical_condition && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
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
                            member_name: '',
                            condition_name: '',
                            medical_details: '',
                            treatment_ongoing: true,
                            long_term_required: true,
                            monthly_expense: 3000,
                            hospital_name: hospitals[0]?.name || '',
                            hospital_location: 'West Godavari, AP',
                            certificate_number: '',
                            issuing_authority: '',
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
                  <div key={idx} className="rounded-xl bg-brand-cream border border-amber-200 p-4 space-y-3 text-xs">
                    <div className="flex justify-between">
                      <span className="font-bold text-amber-800">Medical Record #{idx + 1}</span>
                      <button type="button" onClick={() => setForm((f) => ({ ...f, medical_conditions: f.medical_conditions.filter((_, i) => i !== idx) }))} className="text-rose-600 flex items-center gap-1"><Trash2 className="h-3.5 w-3.5" /> Remove</button>
                    </div>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      <div><label className="label-text">Affected Member</label><input className="input-field py-2" value={mc.member_name} onChange={(e) => setForm((f) => ({ ...f, medical_conditions: f.medical_conditions.map((x, i) => (i === idx ? { ...x, member_name: e.target.value } : x)) }))} /></div>
                      <div><label className="label-text">Medical Condition</label><input className="input-field py-2" placeholder="e.g., Dialysis, Cardiac Care" value={mc.condition_name} onChange={(e) => setForm((f) => ({ ...f, medical_conditions: f.medical_conditions.map((x, i) => (i === idx ? { ...x, condition_name: e.target.value } : x)) }))} /></div>
                      <div><label className="label-text">Monthly Expense (INR)</label><input type="number" className="input-field py-2" value={mc.monthly_expense} onChange={(e) => setForm((f) => ({ ...f, medical_conditions: f.medical_conditions.map((x, i) => (i === idx ? { ...x, monthly_expense: e.target.value } : x)) }))} /></div>
                      <div>
                        <label className="label-text">Hospital Name (West Godavari Directory)</label>
                        <input list="wg-hospitals" className="input-field py-2" value={mc.hospital_name} onChange={(e) => setForm((f) => ({ ...f, medical_conditions: f.medical_conditions.map((x, i) => (i === idx ? { ...x, hospital_name: e.target.value } : x)) }))} />
                        <datalist id="wg-hospitals">
                          {hospitals.map((h) => <option key={h.code} value={h.name} />)}
                        </datalist>
                      </div>
                      <div><label className="label-text">Hospital Location</label><input className="input-field py-2" value={mc.hospital_location} onChange={(e) => setForm((f) => ({ ...f, medical_conditions: f.medical_conditions.map((x, i) => (i === idx ? { ...x, hospital_location: e.target.value } : x)) }))} /></div>
                      <div><label className="label-text">Certificate Number</label><input className="input-field py-2 font-mono" value={mc.certificate_number} onChange={(e) => setForm((f) => ({ ...f, medical_conditions: f.medical_conditions.map((x, i) => (i === idx ? { ...x, certificate_number: e.target.value } : x)) }))} /></div>
                    </div>
                    <div className="flex gap-5">
                      <label className="inline-flex items-center gap-2"><input type="checkbox" checked={mc.treatment_ongoing} onChange={(e) => setForm((f) => ({ ...f, medical_conditions: f.medical_conditions.map((x, i) => (i === idx ? { ...x, treatment_ongoing: e.target.checked } : x)) }))} /> Ongoing treatment</label>
                      <label className="inline-flex items-center gap-2"><input type="checkbox" checked={mc.long_term_required} onChange={(e) => setForm((f) => ({ ...f, medical_conditions: f.medical_conditions.map((x, i) => (i === idx ? { ...x, long_term_required: e.target.checked } : x)) }))} /> Long-term treatment required</label>
                    </div>
                  </div>
                ))}

                <Alert type="warning" className="text-xs">
                  Certificates are checked against the West Godavari government hospital directory, but <strong>never marked Verified automatically</strong> — an authorized officer inspects hospital name, stamp, certificate number, and authority.
                </Alert>

                <div className="rounded-xl border border-dashed border-amber-400 bg-brand-cream p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs"><strong className="text-brand-ink">Upload Medical Certificate / Report / Prescription</strong><p className="text-brand-muted">PDF, JPG, or PNG (max 5 MB).</p></div>
                  <label className="btn-primary text-xs cursor-pointer shrink-0">
                    <Upload className="h-3.5 w-3.5" /> {uploading ? 'Uploading...' : 'Upload Medical Doc'}
                    <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="sr-only" onChange={(e) => handleUpload(e.target.files?.[0], 'medical_certificate', form.medical_conditions[0]?.certificate_number, form.medical_conditions[0]?.hospital_name)} />
                  </label>
                </div>
              </div>
            )}

            {documents.length > 0 && (
              <div className="pt-3 border-t border-amber-100">
                <h3 className="text-xs font-bold uppercase tracking-wide text-brand-ink mb-2">Uploaded Documents ({documents.length})</h3>
                <div className="space-y-2">
                  {documents.map((d) => (
                    <div key={d.id} className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="h-4 w-4 text-amber-600 shrink-0" />
                        <div className="min-w-0">
                          <p className="font-semibold text-brand-ink truncate">{d.original_filename}</p>
                          <p className="text-brand-muted capitalize">{d.doc_type.replaceAll('_', ' ')} {d.doc_number ? `• #${d.doc_number}` : ''}</p>
                        </div>
                      </div>
                      <StatusBadge status={d.verification_status} />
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
              <h2 className="text-lg font-bold text-brand-ink">Step 6: Final Review &amp; Citizen Confirmation</h2>
              <p className="text-xs text-brand-muted">
                AI vulnerability assessment will <strong>only</strong> run after you verify every detail below and explicitly click <strong>Confirm and Proceed</strong>.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              <div className="rounded-xl bg-brand-cream border border-amber-200 p-4 space-y-1">
                <p className="font-bold text-amber-800 uppercase">Basic &amp; Location</p>
                <p><strong>Head:</strong> {form.head_name} ({form.head_age}, {form.head_gender})</p>
                <p><strong>Mobile:</strong> {form.mobile_number}</p>
                <p><strong>Location:</strong> {form.village_or_town}, {form.mandal} Mandal</p>
                <p><strong>District:</strong> West Godavari, Andhra Pradesh ({form.pincode})</p>
                <p><strong>Family Size:</strong> {form.family_size}</p>
              </div>
              <div className="rounded-xl bg-brand-cream border border-amber-200 p-4 space-y-1">
                <p className="font-bold text-amber-800 uppercase">Financial &amp; Burden</p>
                <p><strong>Annual Income:</strong> {formatINR(form.annual_income)}</p>
                <p><strong>Earners / Dependents:</strong> {form.earning_members} / {form.dependents_count}</p>
                <p><strong>Single Earner:</strong> {form.single_earner ? 'Yes' : 'No'}</p>
                <p><strong>Employment:</strong> {form.employment_status}</p>
                <p><strong>Housing:</strong> {form.housing_condition}</p>
              </div>
              <div className="rounded-xl bg-brand-cream border border-amber-200 p-4 space-y-1">
                <p className="font-bold text-amber-800 uppercase">Cards, PwBD &amp; Medical</p>
                <p><strong>Ration Card:</strong> {form.has_ration_card ? `${form.ration_card_type.toUpperCase()} (${form.ration_card_number || '—'})` : 'None'}</p>
                <p><strong>Income Cert:</strong> {form.income_certificate_number || '—'}</p>
                <p><strong>PwBD Members:</strong> {form.has_disability ? form.pwd_details.length : 'None'}</p>
                <p><strong>Medical Expense:</strong> {formatINR(form.monthly_medical_expenses)}/mo</p>
                <p><strong>Uploaded Docs:</strong> {documents.length} file(s)</p>
              </div>
            </div>

            {/* Confirmation Question */}
            <div className="rounded-2xl border-2 border-amber-400 bg-brand-peach/60 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-base font-bold text-brand-ink">Are all the details provided by you correct?</p>
                <p className="text-xs text-brand-muted mt-0.5">
                  {confirmed
                    ? `Confirmed on ${new Date(confirmedAt).toLocaleString()} (v${version}). Editing details resets confirmation.`
                    : 'Clicking Confirm saves your confirmation timestamp & triggers NAYANA multidimensional vulnerability analysis.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5 shrink-0">
                <button type="button" onClick={() => setStep(1)} className="btn-secondary text-xs">
                  <Edit3 className="h-4 w-4" /> Edit Details
                </button>
                <button type="button" disabled={saving} onClick={handleConfirmAndAssess} className="btn-primary text-xs">
                  <CheckCircle2 className="h-4 w-4" /> {saving ? 'Assessing...' : 'Confirm and Proceed'}
                </button>
              </div>
            </div>

            {/* AI Result shown ONLY after Citizen Confirmation */}
            {confirmed && assessment && (
              <div className="card p-6 border-2 border-emerald-300 bg-emerald-50/30 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase text-emerald-700 flex items-center gap-1.5">
                      <BrainCircuit className="h-4 w-4" /> NAYANA AI Assessment Completed (Post-Confirmation)
                    </p>
                    <p className="text-3xl font-extrabold text-brand-ink mt-1">{assessment.total_score.toFixed(1)} / 100</p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <StatusBadge status={assessment.priority_tier} />
                    <span className="text-[11px] font-semibold text-amber-800 flex items-center gap-1">
                      <ShieldAlert className="h-3.5 w-3.5" /> Govt. Verification: PENDING
                    </span>
                  </div>
                </div>
                <p className="text-xs text-brand-ink">{assessment.explanation_summary}</p>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {assessment.factors.map((f) => (
                    <div key={f.factor_key} className="bg-white rounded-xl border border-amber-200 p-3 text-xs">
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
        <div className="mt-8 pt-5 border-t border-amber-100 flex items-center justify-between gap-3">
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
                <button type="button" disabled={saving} onClick={() => saveDraft(false)} className="btn-secondary text-xs">
                  {saving ? 'Saving...' : 'Save Draft'}
                </button>
                <button type="button" onClick={goNext} className="btn-primary text-xs">
                  Next Step <ChevronRight className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

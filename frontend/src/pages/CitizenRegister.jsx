import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, RefreshCw } from 'lucide-react'
import { api } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { Alert } from '../components/UI'
import { BrandLogo } from '../components/BrandLogo'
import { LanguageToggle } from '../components/PublicHeader'
import { PrivacyNotice } from '../components/PrivacyNotice'
import { useLanguage } from '../context/LanguageContext'

function formatApiError(err, fallback) {
  if (!err?.response) {
    return 'Unable to reach the NyayaSetu backend server. Please ensure the FastAPI backend is running and try again.'
  }
  const status = err.response.status
  const detail = err.response.data?.detail
  if (typeof detail === 'string' && detail.trim()) {
    return detail
  }
  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((item) => {
        const field = Array.isArray(item?.loc) ? item.loc[item.loc.length - 1] : ''
        const msg = item?.msg || 'Invalid value'
        return field ? `${String(field).replaceAll('_', ' ')}: ${msg}` : msg
      })
      .join(' • ')
  }
  if (status === 404 || status === 405) {
    return `API endpoint unavailable (HTTP ${status}). If deployed on Vercel, configure VITE_API_BASE_URL to point to your live FastAPI backend.`
  }
  return `${fallback} (HTTP ${status})`
}

export function CitizenRegister() {
  const { saveSession } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()

  const [states, setStates] = useState([])
  const [districts, setDistricts] = useState([])
  const [mandals, setMandals] = useState([])
  const [villages, setVillages] = useState([])

  const [loadingStates, setLoadingStates] = useState(true)
  const [loadingDistricts, setLoadingDistricts] = useState(false)
  const [loadingMandals, setLoadingMandals] = useState(false)
  const [loadingVillages, setLoadingVillages] = useState(false)

  const [locationError, setLocationError] = useState('')
  const [mandalNotice, setMandalNotice] = useState('')

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    date_of_birth: '',
    phone: '',
    address: '',
    state: 'Andhra Pradesh',
    district: 'West Godavari',
    mandal: '',
    village_or_town: '',
    pincode: '',
    password: '',
  })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const loadVillages = useCallback(async (stateName, districtName, mandalName) => {
    if (!stateName || !districtName || !mandalName) {
      setVillages([])
      return
    }
    setLoadingVillages(true)
    setLocationError('')
    try {
      const res = await api.get('/locations/villages', {
        params: { state: stateName, district: districtName, mandal: mandalName },
      })
      const list = Array.isArray(res.data?.villages) ? res.data.villages : []
      const pin = res.data?.pincode || ''
      setVillages(list)
      setForm((f) => ({
        ...f,
        village_or_town: list[0] || '',
        pincode: pin || f.pincode,
      }))
    } catch (err) {
      setVillages([])
      setForm((f) => ({ ...f, village_or_town: '', pincode: '' }))
      setLocationError(formatApiError(err, 'Could not load villages/towns for the selected mandal.'))
    } finally {
      setLoadingVillages(false)
    }
  }, [])

  const loadMandals = useCallback(async (stateName, districtName) => {
    if (!stateName || !districtName) {
      setMandals([])
      setVillages([])
      setMandalNotice('')
      return
    }
    setLoadingMandals(true)
    setLocationError('')
    setMandalNotice('')
    try {
      const res = await api.get('/locations/mandals', {
        params: { state: stateName, district: districtName },
      })
      const list = Array.isArray(res.data?.mandals) ? res.data.mandals : []
      setMandals(list)
      if (list.length === 0) {
        setVillages([])
        setForm((f) => ({ ...f, mandal: '', village_or_town: '', pincode: '' }))
        setMandalNotice(res.data?.message || `No mandal data is currently available for ${districtName} District.`)
        return
      }
      const firstMandal = list[0]
      setForm((f) => ({
        ...f,
        mandal: firstMandal.mandal,
        village_or_town: '',
        pincode: firstMandal.pincode || '',
      }))
      await loadVillages(stateName, districtName, firstMandal.mandal)
    } catch (err) {
      setMandals([])
      setVillages([])
      setForm((f) => ({ ...f, mandal: '', village_or_town: '', pincode: '' }))
      setLocationError(formatApiError(err, 'Could not load mandals for the selected district.'))
    } finally {
      setLoadingMandals(false)
    }
  }, [loadVillages])

  const loadDistricts = useCallback(async (stateName, preferredDistrict = '') => {
    if (!stateName) {
      setDistricts([])
      setMandals([])
      setVillages([])
      setMandalNotice('')
      return
    }
    setLoadingDistricts(true)
    setLocationError('')
    setMandalNotice('')
    try {
      const res = await api.get('/locations/districts', {
        params: { state: stateName },
      })
      const list = Array.isArray(res.data?.districts) ? res.data.districts : []
      setDistricts(list)
      const chosen =
        (preferredDistrict && list.find((d) => d.name === preferredDistrict)?.name)
        || list.find((d) => d.mandals_available)?.name
        || list[0]?.name
        || ''
      setForm((f) => ({
        ...f,
        district: chosen,
        mandal: '',
        village_or_town: '',
        pincode: '',
      }))
      if (chosen) {
        await loadMandals(stateName, chosen)
      }
    } catch (err) {
      setDistricts([])
      setMandals([])
      setVillages([])
      setForm((f) => ({ ...f, district: '', mandal: '', village_or_town: '', pincode: '' }))
      setLocationError(formatApiError(err, 'Could not load districts for the selected state.'))
    } finally {
      setLoadingDistricts(false)
    }
  }, [loadMandals])

  const loadStates = useCallback(async () => {
    setLoadingStates(true)
    setLocationError('')
    try {
      const res = await api.get('/locations/states')
      const list = Array.isArray(res.data?.states) ? res.data.states : []
      setStates(list)
      const defaultState =
        list.find((s) => s.name === 'Andhra Pradesh')?.name || list[0]?.name || ''
      setForm((f) => ({ ...f, state: defaultState }))
      if (defaultState) {
        await loadDistricts(defaultState, 'West Godavari')
      }
    } catch (err) {
      setStates([])
      setDistricts([])
      setMandals([])
      setVillages([])
      setLocationError(formatApiError(err, 'Could not load location data from the backend server.'))
    } finally {
      setLoadingStates(false)
    }
  }, [loadDistricts])

  useEffect(() => {
    loadStates()
  }, [loadStates])

  const handleStateChange = async (stateName) => {
    setError('')
    setDistricts([])
    setMandals([])
    setVillages([])
    setMandalNotice('')
    setForm((f) => ({
      ...f,
      state: stateName,
      district: '',
      mandal: '',
      village_or_town: '',
      pincode: '',
    }))
    await loadDistricts(stateName)
  }

  const handleDistrictChange = async (districtName) => {
    setError('')
    setMandals([])
    setVillages([])
    setMandalNotice('')
    setForm((f) => ({
      ...f,
      district: districtName,
      mandal: '',
      village_or_town: '',
      pincode: '',
    }))
    await loadMandals(form.state, districtName)
  }

  const handleMandalChange = async (mandalName) => {
    setError('')
    const found = mandals.find((m) => m.mandal === mandalName)
    setVillages([])
    setForm((f) => ({
      ...f,
      mandal: mandalName,
      village_or_town: '',
      pincode: found?.pincode || '',
    }))
    await loadVillages(form.state, form.district, mandalName)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!form.state || !form.district) {
      setError('Please select a valid State and District.')
      return
    }
    if (mandals.length === 0 || !form.mandal) {
      setError(mandalNotice || 'Please select a valid Mandal before registering.')
      return
    }
    if (villages.length === 0 || !form.village_or_town) {
      setError('Please select a valid Village / Town before registering.')
      return
    }

    setSubmitting(true)
    try {
      const res = await api.post('/auth/citizen/register', {
        ...form,
        date_of_birth: form.date_of_birth || null,
      })
      saveSession(res.data.access_token, res.data.user)
      navigate('/citizen/family')
    } catch (err) {
      setError(formatApiError(err, 'Registration failed.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-brand-cream flex flex-col justify-center items-center px-4 py-10">
      <div className="w-full max-w-2xl">
        <div className="flex items-center justify-between mb-5">
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-navy-900 hover:text-orange-700">
            <ArrowLeft className="h-4 w-4" /> {t.nav.home}
          </Link>
          <LanguageToggle compact />
        </div>
        <PrivacyNotice />

        <div className="card p-7 sm:p-8 shadow-lg border-amber-200">
          <div className="flex flex-col items-center text-center mb-6">
            <BrandLogo className="h-16 w-auto mb-2" />
            <h1 className="text-xl font-bold text-brand-ink">Citizen Account Registration</h1>
            <p className="text-xs text-brand-muted">West Godavari District, Andhra Pradesh</p>
          </div>

          {error && <Alert type="error" className="mb-4">{error}</Alert>}
          {locationError && (
            <Alert type="error" className="mb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{locationError}</span>
                <button
                  type="button"
                  onClick={loadStates}
                  className="inline-flex items-center gap-1 rounded border border-rose-300 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <RefreshCw className="h-3 w-3" /> Retry
                </button>
              </div>
            </Alert>
          )}
          {mandalNotice && !locationError && (
            <Alert type="warning" className="mb-4">{mandalNotice}</Alert>
          )}

          <form onSubmit={handleSubmit} className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="reg-name" className="label-text">Full Name</label>
              <input id="reg-name" required className="input-field" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
            </div>
            <div>
              <label htmlFor="reg-email" className="label-text">Email Address</label>
              <input id="reg-email" type="email" required className="input-field" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <label htmlFor="reg-phone" className="label-text">Mobile Number</label>
              <input id="reg-phone" required className="input-field" placeholder="+91-9848000000" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div>
              <label htmlFor="reg-dob" className="label-text">Date of Birth</label>
              <input id="reg-dob" type="date" className="input-field" value={form.date_of_birth} onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })} />
            </div>
            <div>
              <label htmlFor="reg-state" className="label-text">State</label>
              <select
                id="reg-state"
                required
                disabled={loadingStates || states.length === 0}
                className="input-field"
                value={form.state}
                onChange={(e) => handleStateChange(e.target.value)}
              >
                {loadingStates ? (
                  <option value="">Loading states...</option>
                ) : states.length === 0 ? (
                  <option value="">No states available</option>
                ) : (
                  <>
                    <option value="">Select State</option>
                    {states.map((s) => (
                      <option key={s.code || s.name} value={s.name}>{s.name}</option>
                    ))}
                  </>
                )}
              </select>
            </div>
            <div>
              <label htmlFor="reg-dist" className="label-text">District</label>
              <select
                id="reg-dist"
                required
                disabled={loadingDistricts || !form.state || districts.length === 0}
                className="input-field"
                value={form.district}
                onChange={(e) => handleDistrictChange(e.target.value)}
              >
                {loadingDistricts ? (
                  <option value="">Loading districts...</option>
                ) : !form.state ? (
                  <option value="">Select State first</option>
                ) : districts.length === 0 ? (
                  <option value="">No districts available</option>
                ) : (
                  <>
                    <option value="">Select District</option>
                    {districts.map((d) => (
                      <option key={d.name} value={d.name}>
                        {d.name}{d.mandals_available ? '' : ' (Mandals not yet loaded)'}
                      </option>
                    ))}
                  </>
                )}
              </select>
            </div>
            <div>
              <label htmlFor="reg-mandal" className="label-text">Mandal {form.district ? `(${form.district})` : ''}</label>
              <select
                id="reg-mandal"
                required
                disabled={loadingMandals || !form.district || mandals.length === 0}
                className="input-field"
                value={form.mandal}
                onChange={(e) => handleMandalChange(e.target.value)}
              >
                {loadingMandals ? (
                  <option value="">Loading mandals...</option>
                ) : !form.district ? (
                  <option value="">Select District first</option>
                ) : mandals.length === 0 ? (
                  <option value="">No mandals available</option>
                ) : (
                  <>
                    <option value="">Select Mandal</option>
                    {mandals.map((m) => (
                      <option key={m.mandal} value={m.mandal}>{m.mandal} ({m.revenue_division} Div.)</option>
                    ))}
                  </>
                )}
              </select>
            </div>
            <div>
              <label htmlFor="reg-vil" className="label-text">Village / Town</label>
              <select
                id="reg-vil"
                required
                disabled={loadingVillages || !form.mandal || villages.length === 0}
                className="input-field"
                value={form.village_or_town}
                onChange={(e) => setForm({ ...form, village_or_town: e.target.value })}
              >
                {loadingVillages ? (
                  <option value="">Loading villages / towns...</option>
                ) : !form.mandal ? (
                  <option value="">Select Mandal first</option>
                ) : villages.length === 0 ? (
                  <option value="">No villages / towns available</option>
                ) : (
                  <>
                    <option value="">Select Village / Town</option>
                    {villages.map((v) => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </>
                )}
              </select>
            </div>
            <div>
              <label htmlFor="reg-pin" className="label-text">PIN Code</label>
              <input id="reg-pin" required className="input-field" value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="reg-addr" className="label-text">Complete Residential Address</label>
              <textarea id="reg-addr" rows={2} required className="input-field" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="reg-pw" className="label-text">Create Password (min 8 characters)</label>
              <input id="reg-pw" type="password" minLength={8} required className="input-field" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </div>
            <div className="sm:col-span-2 pt-2">
              <button
                type="submit"
                disabled={submitting || loadingStates || loadingDistricts || loadingMandals || loadingVillages}
                className="btn-primary w-full"
              >
                {submitting ? 'Creating Account...' : 'Register & Proceed to 5-Step Family Registration'}
              </button>
            </div>
          </form>

          <p className="mt-5 text-center text-xs text-brand-muted">
            Already registered? <Link to="/login/citizen" className="font-semibold text-amber-700 hover:underline">Sign in here</Link>
          </p>
        </div>
      </div>
    </div>
  )
}

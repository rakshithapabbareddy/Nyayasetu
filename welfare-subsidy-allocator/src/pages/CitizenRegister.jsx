import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { api } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { Alert } from '../components/UI'
import { BrandLogo } from '../components/BrandLogo'
import { LanguageToggle } from '../components/PublicHeader'
import { PrivacyNotice } from '../components/PrivacyNotice'
import { useLanguage } from '../context/LanguageContext'

export function CitizenRegister() {
  const { saveSession } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [mandals, setMandals] = useState([])
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    date_of_birth: '',
    phone: '',
    address: '',
    state: 'Andhra Pradesh',
    district: 'West Godavari',
    mandal: 'Bhimavaram',
    village_or_town: 'Bhimavaram Town',
    pincode: '534201',
    password: '',
  })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    api.get('/locations/west-godavari').then((r) => {
      const list = r.data.mandals || []
      setMandals(list)
      if (list.length > 0) {
        setForm((f) => ({
          ...f,
          mandal: list[0].mandal,
          village_or_town: list[0].villages?.[0] || '',
          pincode: list[0].pincode || '',
        }))
      }
    }).catch(() => {})
  }, [])

  const currentMandal = mandals.find((m) => m.mandal === form.mandal)

  const handleMandalChange = (mandalName) => {
    const found = mandals.find((m) => m.mandal === mandalName)
    setForm((f) => ({
      ...f,
      mandal: mandalName,
      village_or_town: found?.villages?.[0] || '',
      pincode: found?.pincode || '',
    }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const res = await api.post('/auth/citizen/register', {
        ...form,
        date_of_birth: form.date_of_birth || null,
      })
      saveSession(res.data.access_token, res.data.user)
      navigate('/citizen/family')
    } catch (err) {
      setError(err.response?.data?.detail || 'Registration failed.')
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
              <input id="reg-state" readOnly className="input-field bg-brand-cream" value={form.state} />
            </div>
            <div>
              <label htmlFor="reg-dist" className="label-text">District</label>
              <input id="reg-dist" readOnly className="input-field bg-brand-cream" value={form.district} />
            </div>
            <div>
              <label htmlFor="reg-mandal" className="label-text">Mandal (West Godavari)</label>
              <select id="reg-mandal" className="input-field" value={form.mandal} onChange={(e) => handleMandalChange(e.target.value)}>
                {mandals.map((m) => (
                  <option key={m.mandal} value={m.mandal}>{m.mandal} ({m.revenue_division} Div.)</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="reg-vil" className="label-text">Village / Town</label>
              <select id="reg-vil" className="input-field" value={form.village_or_town} onChange={(e) => setForm({ ...form, village_or_town: e.target.value })}>
                {(currentMandal?.villages || [form.village_or_town]).map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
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
              <button type="submit" disabled={submitting} className="btn-primary w-full">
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

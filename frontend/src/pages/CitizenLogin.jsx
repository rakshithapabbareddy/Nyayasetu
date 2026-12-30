import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { KeyRound, ArrowLeft } from 'lucide-react'
import { api } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { Alert, Modal } from '../components/UI'
import { BrandLogo } from '../components/BrandLogo'
import { LanguageToggle } from '../components/PublicHeader'
import { PrivacyNotice } from '../components/PrivacyNotice'
import { useLanguage } from '../context/LanguageContext'

export function CitizenLogin() {
  const { saveSession } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [demoLoading, setDemoLoading] = useState(false)

  const [resetOpen, setResetOpen] = useState(false)
  const [resetEmail, setResetEmail] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [resetMsg, setResetMsg] = useState('')
  const [resetErr, setResetErr] = useState('')

  const runCitizenLogin = async (identVal, pwVal, isDemo = false) => {
    setError('')
    if (isDemo) setDemoLoading(true)
    else setSubmitting(true)
    try {
      const res = await api.post('/auth/citizen/login', { identifier: identVal, password: pwVal })
      saveSession(res.data.access_token, res.data.user)
      navigate('/citizen/dashboard')
    } catch (err) {
      setError(err.response?.data?.detail || 'Invalid credentials. Please try again.')
    } finally {
      setSubmitting(false)
      setDemoLoading(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    await runCitizenLogin(identifier, password, false)
  }

  const handleDemoCitizenLogin = async () => {
    await runCitizenLogin('citizen.demo@nyayasetu.in', 'Citizen@123', true)
  }

  const handleRequestReset = async (e) => {
    e.preventDefault()
    setResetErr('')
    setResetMsg('')
    try {
      const res = await api.post('/auth/forgot-password', { email: resetEmail })
      setResetMsg(res.data.message)
      if (res.data.dev_reset_token) setResetToken(res.data.dev_reset_token)
    } catch (err) {
      setResetErr(err.response?.data?.detail || 'Failed to request reset token.')
    }
  }

  const handleConfirmReset = async (e) => {
    e.preventDefault()
    setResetErr('')
    try {
      const res = await api.post('/auth/reset-password', { token: resetToken, new_password: newPassword })
      setResetMsg(res.data.message)
      setNewPassword('')
    } catch (err) {
      setResetErr(err.response?.data?.detail || 'Failed to reset password.')
    }
  }

  return (
    <div className="min-h-screen bg-brand-cream flex flex-col justify-center items-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="flex items-center justify-between mb-5">
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-navy-900 hover:text-orange-700">
            <ArrowLeft className="h-4 w-4" /> {t.nav.home}
          </Link>
          <LanguageToggle compact />
        </div>
        <PrivacyNotice compact />

        <div className="card p-7 sm:p-8 shadow-lg border-amber-200">
          <div className="flex flex-col items-center text-center mb-6">
            <BrandLogo className="h-20 w-auto mb-3" />
            <h1 className="text-xl font-bold text-brand-ink">Registered Citizen Login</h1>
            <p className="text-xs text-brand-muted mt-0.5">West Godavari District &bull; Andhra Pradesh</p>
          </div>

          {error && <Alert type="error" className="mb-4">{error}</Alert>}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="cit-ident" className="label-text">Email or Person ID</label>
              <input
                id="cit-ident"
                type="text"
                required
                className="input-field"
                placeholder="citizen.demo@nyayasetu.in or PER-WG-00001"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="cit-pw" className="label-text mb-0">Password</label>
                <button type="button" onClick={() => setResetOpen(true)} className="text-xs font-semibold text-amber-700 hover:underline">
                  Forgot password?
                </button>
              </div>
              <input id="cit-pw" type="password" required className="input-field" placeholder="Enter your password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <button type="submit" disabled={submitting || demoLoading} className="btn-primary w-full">
              {submitting ? 'Signing in...' : 'Sign In as Registered Citizen'}
            </button>
          </form>

          {/* One-Click Demo Login (Registered Citizen) */}
          <div className="mt-5 rounded-xl border-2 border-blue-200 bg-blue-50/70 p-4 text-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold text-navy-900">One-Click Presentation Access</p>
              <span className="rounded-full bg-blue-200 border border-blue-300 px-2 py-0.5 text-[10px] font-extrabold text-navy-900 uppercase">
                DEMO ACCOUNT
              </span>
            </div>
            <p className="text-[11px] text-slate-600">
              Signs in instantly to the pre-created synthetic citizen profile (<span className="font-mono font-semibold">PER-WG-00001 / WG-FAM-0001</span>) with sample family, income, medical &amp; application records.
            </p>
            <button
              type="button"
              disabled={demoLoading || submitting}
              onClick={handleDemoCitizenLogin}
              className="w-full rounded-lg bg-navy-900 hover:bg-navy-800 text-white font-bold py-2.5 text-sm shadow transition disabled:opacity-60"
            >
              {demoLoading ? 'Signing in as Demo Citizen...' : 'Login as Demo Registered User'}
            </button>
            <p className="pt-1 border-t border-blue-200/80 text-[10px] font-mono text-slate-600">
              Demo Credentials: citizen.demo@nyayasetu.in / Citizen@123
            </p>
          </div>

          <div className="mt-5 pt-4 border-t border-amber-100 text-center space-y-2 text-xs">
            <p className="text-brand-muted">
              New applicant? <Link to="/register/citizen" className="font-semibold text-amber-700 hover:underline">Register your account</Link>
            </p>
            <p className="text-brand-muted">
              Government officer? <Link to="/login/officer" className="font-semibold text-brand-ink hover:underline">Government Officer Login</Link>
            </p>
          </div>
        </div>
      </div>

      <Modal open={resetOpen} onClose={() => setResetOpen(false)} title="Citizen Password Recovery" maxWidth="max-w-md">
        <div className="space-y-4">
          {resetMsg && <Alert type="success">{resetMsg}</Alert>}
          {resetErr && <Alert type="error">{resetErr}</Alert>}
          <form onSubmit={handleRequestReset} className="space-y-3">
            <div>
              <label htmlFor="reset-email" className="label-text">Registered Email</label>
              <input id="reset-email" type="email" required className="input-field" value={resetEmail} onChange={(e) => setResetEmail(e.target.value)} />
            </div>
            <button type="submit" className="btn-secondary w-full"><KeyRound className="h-4 w-4" /> Request Recovery Token</button>
          </form>
          <form onSubmit={handleConfirmReset} className="space-y-3 pt-4 border-t border-amber-100">
            <div>
              <label htmlFor="reset-tok" className="label-text">Recovery Token</label>
              <input id="reset-tok" type="text" required className="input-field font-mono text-xs" value={resetToken} onChange={(e) => setResetToken(e.target.value)} />
            </div>
            <div>
              <label htmlFor="reset-new-pw" className="label-text">New Password (min 8 chars)</label>
              <input id="reset-new-pw" type="password" minLength={8} required className="input-field" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </div>
            <button type="submit" className="btn-primary w-full">Update Password</button>
          </form>
        </div>
      </Modal>
    </div>
  )
}

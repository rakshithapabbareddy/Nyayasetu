import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react'
import { api } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { Alert } from '../components/UI'
import { BrandLogo } from '../components/BrandLogo'
import { LanguageToggle } from '../components/PublicHeader'

function ApMapIllustration() {
  return (
    <svg viewBox="0 0 360 175" className="w-full max-w-sm mx-auto opacity-90" aria-hidden="true">
      {/* Subtle stylized Andhra Pradesh coastal outline */}
      <path
        d="M55,148 C48,125 65,105 90,95 C115,85 130,62 162,55 C195,48 232,26 270,18 C295,12 315,24 304,42 C288,66 248,78 214,98 C186,114 162,135 128,148 C100,158 64,164 55,148 Z"
        fill="rgba(255,255,255,0.08)"
        stroke="rgba(245,158,11,0.7)"
        strokeWidth="2"
      />
      {/* Highlighted West Godavari dot */}
      <circle cx="204" cy="82" r="8" fill="#F59E0B" />
      <circle cx="204" cy="82" r="16" fill="rgba(245,158,11,0.25)" />
      <text x="220" y="86" fill="#FDE68A" fontSize="11" fontWeight="700">West Godavari</text>
      {/* Stylized family silhouette icons */}
      <g transform="translate(86,105)" fill="rgba(255,255,255,0.85)">
        <circle cx="16" cy="10" r="6" />
        <path d="M7,36 C7,24 25,24 25,36 Z" />
        <circle cx="38" cy="12" r="5.5" />
        <path d="M30,36 C30,25 46,25 46,36 Z" />
        <circle cx="56" cy="18" r="4" fill="#FCD34D" />
        <path d="M50,36 C50,27 62,27 62,36 Z" fill="#FCD34D" />
      </g>
    </svg>
  )
}

function GovtBuildingIllustration() {
  return (
    <svg viewBox="0 0 280 96" className="w-56 mx-auto mb-4" aria-hidden="true">
      <rect x="20" y="82" width="240" height="6" rx="3" fill="#0F2942" />
      <rect x="34" y="74" width="212" height="8" fill="#1E3A5F" />
      <rect x="44" y="38" width="192" height="36" fill="#EEF3F8" stroke="#0F2942" strokeWidth="1.5" />
      {[62, 92, 122, 152, 182, 212].map((x) => (
        <rect key={x} x={x} y="42" width="8" height="32" rx="1" fill="#0F2942" opacity="0.88" />
      ))}
      <polygon points="30,38 140,12 250,38" fill="#0F2942" />
      <circle cx="140" cy="27" r="6" fill="#F59E0B" />
      <rect x="130" y="54" width="20" height="20" rx="2" fill="#EA580C" opacity="0.85" />
    </svg>
  )
}

export function OfficerLogin() {
  const { saveSession } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [employeeId, setEmployeeId] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [demoLoading, setDemoLoading] = useState(false)

  const runOfficerLogin = async (empIdVal, pwVal, isDemo = false) => {
    setError('')
    if (isDemo) setDemoLoading(true)
    else setSubmitting(true)
    try {
      const res = await api.post('/auth/officer/login', {
        employee_id: empIdVal.trim().toUpperCase(),
        password: pwVal,
      })
      saveSession(res.data.access_token, res.data.user)
      navigate('/officer/dashboard')
    } catch (err) {
      setError(err.response?.data?.detail || 'Invalid Employee ID or password.')
    } finally {
      setSubmitting(false)
      setDemoLoading(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    await runOfficerLogin(employeeId, password, false)
  }

  const handleDemoOfficerLogin = async () => {
    await runOfficerLogin('EMP-WGD-ADM-001', 'Admin@123', true)
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-white">
      {/* LEFT: Dark Navy-Blue Panel */}
      <div className="bg-gradient-to-br from-navy-900 via-navy-800 to-[#163656] text-white p-8 sm:p-12 flex flex-col justify-between">
        <div>
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-amber-300 mb-8">
            <ArrowLeft className="h-4 w-4" /> {t.nav.home}
          </Link>

          <div className="inline-block bg-white rounded-2xl p-3 shadow-lg mb-7">
            <BrandLogo className="h-16 w-auto" rounded="rounded-lg" />
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            {t.auth.officerLoginTitle}
          </h1>
          <p className="mt-2.5 text-base font-medium text-amber-300">
            {t.auth.officerLoginSub}
          </p>
          <p className="mt-4 text-sm text-slate-300 tracking-wide">
            {t.auth.officerTagline}
          </p>
        </div>

        <div className="mt-10 pt-6 border-t border-white/15">
          <ApMapIllustration />
          <p className="text-center text-[11px] text-slate-400 mt-2">
            20 Mandals &bull; 5 Municipalities &bull; Akividu Nagar Panchayat
          </p>
        </div>
      </div>

      {/* RIGHT: Clean White Form Panel */}
      <div className="bg-white p-8 sm:p-12 flex flex-col justify-between">
        <div className="flex justify-end">
          <LanguageToggle />
        </div>

        <div className="w-full max-w-md mx-auto my-8">
          <GovtBuildingIllustration />

          <h2 className="text-2xl font-bold text-navy-900 text-center">{t.auth.officerLoginTitle}</h2>
          <p className="text-xs text-slate-500 text-center mt-1 mb-6 flex items-center justify-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-navy-800" />
            {t.auth.officerNotice}
          </p>

          {error && <Alert type="error" className="mb-4">{error}</Alert>}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="emp-id" className="label-text">{t.auth.employeeId}</label>
              <input
                id="emp-id"
                required
                className="input-field font-mono uppercase"
                placeholder="EMP-WGD-ADM-001"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="emp-pw" className="label-text">{t.auth.password}</label>
              <input
                id="emp-pw"
                type="password"
                required
                className="input-field"
                placeholder="Enter official password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <button
              type="submit"
              disabled={submitting || demoLoading}
              className="w-full rounded-lg bg-navy-900 hover:bg-navy-800 text-white font-bold py-3 text-sm shadow-md transition disabled:opacity-60"
            >
              {submitting ? t.auth.signingIn : t.auth.signIn}
            </button>
          </form>

          {/* One-Click Demo Login (Government Officer) */}
          <div className="mt-6 rounded-xl border-2 border-amber-300 bg-amber-50/70 p-4 text-xs space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold text-navy-900 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-amber-600" />
                One-Click Presentation Access
              </p>
              <span className="rounded-full bg-amber-200 border border-amber-300 px-2 py-0.5 text-[10px] font-extrabold text-amber-900 uppercase">
                DEMO ACCOUNT
              </span>
            </div>
            <p className="text-[11px] text-slate-600">
              Automatically signs in with the predefined demonstration administrator account (<span className="font-mono font-semibold">EMP-WGD-ADM-001</span>). No real citizen data is exposed.
            </p>
            <button
              type="button"
              disabled={demoLoading || submitting}
              onClick={handleDemoOfficerLogin}
              className="w-full rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold py-2.5 text-sm shadow transition disabled:opacity-60"
            >
              {demoLoading ? 'Signing in as Demo Officer...' : 'Login as Demo Government Officer'}
            </button>
            <p className="pt-1 border-t border-amber-200/80 text-[10px] font-mono text-slate-600">
              Demo Credentials: EMP-WGD-ADM-001 / Admin@123
            </p>
          </div>
        </div>

        <p className="text-center text-[11px] text-slate-400">
          Citizens should sign in via the{' '}
          <Link to="/login/citizen" className="text-navy-800 font-semibold hover:underline">
            {t.nav.citizenLogin}
          </Link>
        </p>
      </div>
    </div>
  )
}

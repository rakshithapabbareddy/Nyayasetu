import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Baby,
  Briefcase,
  Building2,
  ClipboardList,
  Cpu,
  GraduationCap,
  HeartPulse,
  Home,
  IndianRupee,
  LayoutGrid,
  ShieldCheck,
  Sprout,
  UserPlus,
  Users,
  Accessibility,
  CheckCircle2,
} from 'lucide-react'
import { PublicHeader } from '../components/PublicHeader'
import { PublicFooter } from '../components/PublicFooter'
import { BrandLogo } from '../components/BrandLogo'
import { useLanguage } from '../context/LanguageContext'

const CATEGORY_CARDS = [
  { key: 'healthcare', query: 'Healthcare Assistance', icon: HeartPulse, color: 'text-rose-600 bg-rose-50 border-rose-100' },
  { key: 'education', query: 'Education Assistance', icon: GraduationCap, color: 'text-blue-700 bg-blue-50 border-blue-100' },
  { key: 'agriculture', query: 'Agriculture Assistance', icon: Sprout, color: 'text-emerald-700 bg-emerald-50 border-emerald-100' },
  { key: 'housing', query: 'Housing Assistance', icon: Home, color: 'text-amber-700 bg-amber-50 border-amber-100' },
  { key: 'womenChild', query: 'Women Welfare', icon: Baby, color: 'text-pink-700 bg-pink-50 border-pink-100' },
  { key: 'social', query: 'Social Security Pensions', icon: Users, color: 'text-indigo-700 bg-indigo-50 border-indigo-100' },
  { key: 'employment', query: 'Employment & Livelihood', icon: Briefcase, color: 'text-cyan-700 bg-cyan-50 border-cyan-100' },
  { key: 'disability', query: 'Disability Welfare', icon: Accessibility, color: 'text-purple-700 bg-purple-50 border-purple-100' },
  { key: 'financial', query: 'Food Security', icon: IndianRupee, color: 'text-orange-700 bg-orange-50 border-orange-100' },
  { key: 'other', query: 'ALL', icon: LayoutGrid, color: 'text-slate-700 bg-slate-100 border-slate-200' },
]

export function LandingPage() {
  const { t } = useLanguage()

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#F4F7FB] flex flex-col">
      <PublicHeader />

      {/* JanSamarth-inspired Hero Section */}
      <section className="relative w-full bg-gradient-to-br from-navy-900 via-navy-800 to-[#183E63] text-white border-b-4 border-amber-500 overflow-hidden">
        <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-16 py-12 lg:py-16 xl:py-20 grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full bg-amber-500/20 border border-amber-400/50 px-3.5 py-1 text-xs font-semibold text-amber-200 mb-5">
              <Building2 className="h-3.5 w-3.5" />
              {t.hero.badge}
            </span>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.14]">
              {t.hero.title}
            </h1>
            <p className="mt-4 text-base sm:text-lg text-slate-200 max-w-2xl leading-relaxed">
              {t.hero.subtitle}
            </p>

            <div className="mt-8 flex flex-wrap gap-3.5">
              <Link to="/check-eligibility" className="btn-primary px-6 py-3 text-sm shadow-lg">
                <CheckCircle2 className="h-4 w-4" />
                {t.hero.ctaEligibility}
              </Link>
              <Link
                to="/schemes"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-white px-6 py-3 text-sm font-semibold text-navy-900 shadow-lg hover:bg-slate-100 transition"
              >
                {t.hero.ctaSchemes}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-10 grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-xl">
              {[
                { val: '20', label: t.hero.statMandals },
                { val: '5 + 1', label: t.hero.statUlbs },
                { val: '18', label: t.hero.statSchemes },
                { val: '105', label: t.hero.statFamilies },
              ].map((st) => (
                <div key={st.label} className="rounded-lg bg-white/10 border border-white/15 px-3 py-2.5">
                  <p className="text-xl font-extrabold text-amber-400">{st.val}</p>
                  <p className="text-[11px] text-slate-200">{st.label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Right Official Logo & Civic Governance Illustration Card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 text-center text-navy-900">
              <BrandLogo className="h-48 sm:h-56 mx-auto" rounded="rounded-xl" />
              <div className="mt-4 pt-4 border-t border-slate-200 grid grid-cols-2 gap-3 text-xs">
                <Link to="/login/citizen" className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 font-semibold text-navy-900 hover:border-amber-500 hover:bg-amber-50 transition flex items-center justify-center gap-1.5">
                  <Users className="h-4 w-4 text-amber-600" /> {t.nav.citizenLogin}
                </Link>
                <Link to="/login/officer" className="rounded-lg bg-navy-800 px-3 py-2.5 font-semibold text-white hover:bg-navy-700 transition flex items-center justify-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-amber-400" /> {t.nav.officerLogin}
                </Link>
              </div>
              <p className="mt-3 text-[11px] text-slate-500">
                Bhimavaram &bull; Tadepalligudem &bull; Narasapuram &bull; Palakollu &bull; Tanuku &bull; Akividu NP
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* JanSamarth-inspired 4-Step How It Works */}
      <section id="how-it-works" className="w-full px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-16 py-16">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="text-xs font-bold uppercase tracking-wider text-orange-600">Simple 4-Step Journey</span>
          <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold text-navy-900">{t.how.heading}</h2>
          <p className="mt-2 text-sm text-slate-600">{t.how.sub}</p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5 relative">
          {[
            { num: '1', icon: UserPlus, title: t.how.s1Title, desc: t.how.s1Desc },
            { num: '2', icon: ClipboardList, title: t.how.s2Title, desc: t.how.s2Desc },
            { num: '3', icon: Cpu, title: t.how.s3Title, desc: t.how.s3Desc },
            { num: '4', icon: ShieldCheck, title: t.how.s4Title, desc: t.how.s4Desc },
          ].map((s, idx) => {
            const Icon = s.icon
            return (
              <div key={s.num} className="card p-6 relative flex flex-col hover:shadow-md hover:border-navy-800/30 transition">
                <div className="flex items-center justify-between mb-4">
                  <div className="h-11 w-11 rounded-xl bg-navy-800 text-white flex items-center justify-center shadow">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-orange-700 bg-orange-50 border border-orange-200 px-2.5 py-1 rounded-full">
                    Step {s.num}
                  </span>
                </div>
                <h3 className="text-base font-bold text-navy-900">{s.title}</h3>
                <p className="mt-2 text-xs text-slate-600 leading-relaxed">{s.desc}</p>
                {idx < 3 && (
                  <ArrowRight className="hidden lg:block h-5 w-5 text-amber-500 absolute -right-3.5 top-12 z-10 bg-[#F4F7FB] rounded-full" />
                )}
              </div>
            )
          })}
        </div>
      </section>

      {/* myScheme-inspired 10 Category Cards */}
      <section className="w-full bg-white border-y border-slate-200 py-16">
        <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-16">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <span className="text-xs font-bold uppercase tracking-wider text-orange-600">myScheme-Inspired Discovery</span>
            <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold text-navy-900">{t.categories.heading}</h2>
            <p className="mt-2 text-sm text-slate-600">{t.categories.sub}</p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {CATEGORY_CARDS.map((c) => {
              const Icon = c.icon
              const item = t.categories.items[c.key]
              const href = c.query === 'ALL' ? '/schemes' : `/schemes?category=${encodeURIComponent(c.query)}`
              return (
                <Link
                  key={c.key}
                  to={href}
                  className="group card p-5 hover:border-amber-500 hover:shadow-md transition flex flex-col justify-between"
                >
                  <div>
                    <div className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border ${c.color} mb-3.5`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-sm font-bold text-navy-900 leading-snug group-hover:text-orange-700 transition">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-[11px] text-slate-600 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-navy-800 group-hover:text-orange-700">
                    {t.categories.explore} <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition" />
                  </span>
                </Link>
              )
            })}
          </div>
        </div>
      </section>

      {/* About NyayaSetu Section */}
      <section className="w-full px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-16 py-16">
        <div className="card p-8 sm:p-10 bg-gradient-to-r from-white to-slate-50 border-l-4 border-l-navy-800 grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-8">
            <span className="text-xs font-bold uppercase tracking-wider text-orange-600">{t.nav.about}</span>
            <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold text-navy-900">{t.about.heading}</h2>
            <p className="mt-3 text-sm text-slate-600 leading-relaxed max-w-2xl">{t.about.desc}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link to="/about" className="btn-ink text-xs">{t.nav.about} →</Link>
              <Link to="/register/citizen" className="btn-primary text-xs">{t.nav.register}</Link>
            </div>
          </div>
          <div className="lg:col-span-4 rounded-xl bg-slate-50 border border-slate-200 p-5 text-xs space-y-2">
            <p className="font-bold text-navy-900 uppercase tracking-wide">Demo Credentials (Prototype)</p>
            <div className="rounded-lg bg-white border border-slate-200 p-3 font-mono text-[11px]">
              <p className="font-sans font-semibold text-orange-700">Citizen Demo (WG-FAM-0001)</p>
              <p>citizen.demo@nyayasetu.in / Citizen@123</p>
            </div>
            <div className="rounded-lg bg-white border border-slate-200 p-3 font-mono text-[11px]">
              <p className="font-sans font-semibold text-navy-800">Officer Admin (All Mandals)</p>
              <p>EMP-WGD-ADM-001 / Admin@123</p>
            </div>
          </div>
        </div>
      </section>

      <PublicFooter />
    </div>
  )
}

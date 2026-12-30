import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Menu, X, Languages } from 'lucide-react'
import { BrandLogo } from './BrandLogo'
import { useLanguage } from '../context/LanguageContext'

export function LanguageToggle({ compact = false }) {
  const { lang, setLang } = useLanguage()
  return (
    <div
      role="group"
      aria-label="Language selector"
      className="inline-flex items-center rounded-lg border border-slate-300 bg-white p-0.5 shadow-sm"
    >
      <Languages className="h-3.5 w-3.5 text-navy-700 mx-1.5 hidden sm:block" />
      <button
        type="button"
        onClick={() => setLang('en')}
        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
          lang === 'en' ? 'bg-navy-800 text-white' : 'text-navy-800 hover:bg-slate-100'
        }`}
      >
        English
      </button>
      <button
        type="button"
        onClick={() => setLang('te')}
        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
          lang === 'te' ? 'bg-navy-800 text-white' : 'text-navy-800 hover:bg-slate-100'
        }`}
      >
        తెలుగు
      </button>
      {compact && null}
    </div>
  )
}

export function PublicHeader() {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)

  const links = [
    { to: '/', label: t.nav.home },
    { to: '/schemes', label: t.nav.schemes },
    { to: '/check-eligibility', label: t.nav.eligibility },
    { to: '/#how-it-works', label: t.nav.howItWorks, hash: true },
    { to: '/about', label: t.nav.about },
    { to: '/contact', label: t.nav.contact },
  ]

  return (
    <header className="sticky top-0 z-40 w-full bg-white border-b border-slate-200 shadow-sm">
      {/* Subtle India Gov Tricolor / Saffron-Navy Strip */}
      <div className="h-1 bg-gradient-to-r from-amber-500 via-white to-navy-800" />
      <div className="w-full px-4 sm:px-6 lg:px-8 min-h-[4.5rem] min-[1680px]:h-20 py-2 min-[1680px]:py-0 flex items-center justify-between gap-3">
        <Link to="/" className="flex items-center gap-3 shrink-0">
          <BrandLogo className="h-12 w-auto" />
          <div className="hidden xl:block border-l border-slate-200 pl-3">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-amber-600">
              NyayaSetu
            </span>
            <span className="block text-xs font-semibold text-navy-900 whitespace-nowrap">
              {t.brandSub}
            </span>
          </div>
        </Link>

        <nav className="hidden min-[1680px]:flex items-center gap-1" aria-label="Main navigation">
          {links.map((l) =>
            l.hash ? (
              <a
                key={l.to}
                href={l.to}
                className="px-2.5 py-2 rounded-lg text-xs font-semibold text-navy-800 hover:bg-slate-100 transition whitespace-nowrap"
              >
                {l.label}
              </a>
            ) : (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) =>
                  `px-2.5 py-2 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                    isActive ? 'bg-navy-50 text-navy-900 border-b-2 border-amber-500 rounded-b-none' : 'text-navy-800 hover:bg-slate-100'
                  }`
                }
              >
                {l.label}
              </NavLink>
            )
          )}
        </nav>

        <div className="hidden lg:flex items-center gap-2 shrink-0">
          <LanguageToggle />
          <Link to="/login/citizen" className="btn-secondary text-xs py-2 px-3 whitespace-nowrap">
            {t.nav.citizenLogin}
          </Link>
          <Link to="/login/officer" className="btn-ink text-xs py-2 px-3 whitespace-nowrap">
            {t.nav.officerLogin}
          </Link>
          <Link to="/register/citizen" className="btn-primary text-xs py-2 px-3 whitespace-nowrap">
            {t.nav.register}
          </Link>
        </div>

        <div className="flex lg:hidden items-center gap-2 shrink-0">
          <LanguageToggle compact />
          <button
            type="button"
            className="rounded-lg border border-slate-300 p-2 text-navy-900"
            onClick={() => setOpen((v) => !v)}
            aria-label="Toggle navigation menu"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Laptop / Desktop compact nav row (1024px–1679px) prevents horizontal overflow without hiding links */}
      <nav
        className="hidden lg:flex min-[1680px]:hidden w-full border-t border-slate-100 bg-slate-50/70 px-4 sm:px-6 lg:px-8 h-10 items-center gap-1 overflow-x-auto"
        aria-label="Main navigation"
      >
        {links.map((l) =>
          l.hash ? (
            <a
              key={l.to}
              href={l.to}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-navy-800 hover:bg-white transition whitespace-nowrap"
            >
              {l.label}
            </a>
          ) : (
            <NavLink
              key={l.to}
              to={l.to}
              className={({ isActive }) =>
                `px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                  isActive ? 'bg-white text-navy-900 border-b-2 border-amber-500 rounded-b-none' : 'text-navy-800 hover:bg-white'
                }`
              }
            >
              {l.label}
            </NavLink>
          )
        )}
      </nav>

      {open && (
        <div className="lg:hidden border-t border-slate-200 bg-slate-50 px-4 py-3 space-y-1">
          {links.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              onClick={() => setOpen(false)}
              className="block rounded-lg px-3 py-2 text-sm font-medium text-navy-900 hover:bg-white"
            >
              {l.label}
            </Link>
          ))}
          <div className="pt-2 grid grid-cols-2 gap-2">
            <Link to="/login/citizen" onClick={() => setOpen(false)} className="btn-secondary text-xs py-2">{t.nav.citizenLogin}</Link>
            <Link to="/login/officer" onClick={() => setOpen(false)} className="btn-ink text-xs py-2">{t.nav.officerLogin}</Link>
            <Link to="/register/citizen" onClick={() => setOpen(false)} className="btn-primary col-span-2 text-xs py-2">{t.nav.register}</Link>
          </div>
        </div>
      )}
    </header>
  )
}

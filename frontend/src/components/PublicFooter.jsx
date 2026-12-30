import { Link } from 'react-router-dom'
import { Globe, Mail, MapPin, Phone } from 'lucide-react'
import { BrandLogo } from './BrandLogo'
import { useLanguage } from '../context/LanguageContext'

export function PublicFooter() {
  const { t } = useLanguage()
  return (
    <footer className="mt-auto w-full bg-navy-900 text-slate-200 border-t-4 border-amber-500">
      <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-16 py-12 grid sm:grid-cols-2 lg:grid-cols-4 gap-8 text-xs">
        <div className="space-y-3">
          <div className="inline-block bg-white rounded-xl p-2 shadow">
            <BrandLogo className="h-12 w-auto" rounded="rounded-lg" />
          </div>
          <p className="text-slate-300 leading-relaxed">
            AI-Powered, Equity-First Welfare Subsidy Allocation Platform for{' '}
            <strong className="text-white">West Godavari District, Andhra Pradesh</strong>.
          </p>
        </div>

        <div>
          <h3 className="text-sm font-bold text-white mb-3">{t.footer.about}</h3>
          <ul className="space-y-2 text-slate-300">
            <li><Link to="/" className="hover:text-amber-400 transition">{t.nav.home}</Link></li>
            <li><Link to="/schemes" className="hover:text-amber-400 transition">{t.nav.schemes}</Link></li>
            <li><Link to="/check-eligibility" className="hover:text-amber-400 transition">{t.nav.eligibility}</Link></li>
            <li><Link to="/about" className="hover:text-amber-400 transition">{t.footer.about}</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-bold text-white mb-3">{t.footer.help}</h3>
          <ul className="space-y-2 text-slate-300">
            <li><Link to="/contact" className="hover:text-amber-400 transition">{t.footer.faq}</Link></li>
            <li><Link to="/contact" className="hover:text-amber-400 transition">{t.footer.privacy}</Link></li>
            <li><Link to="/contact" className="hover:text-amber-400 transition">{t.footer.terms}</Link></li>
            <li><Link to="/login/officer" className="hover:text-amber-400 transition">{t.nav.officerLogin}</Link></li>
          </ul>
        </div>

        <div className="space-y-2 text-slate-300">
          <h3 className="text-sm font-bold text-white mb-3">{t.footer.contact}</h3>
          <p className="flex items-start gap-2"><MapPin className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" /> Collectorate Complex, Bhimavaram, West Godavari, AP – 534201</p>
          <p className="flex items-center gap-2"><Phone className="h-4 w-4 text-amber-400 shrink-0" /> 1902 (Citizen Helpline Ref.)</p>
          <p className="flex items-center gap-2"><Mail className="h-4 w-4 text-amber-400 shrink-0" /> support@nyayasetu.ap.gov.in (Demo)</p>
          <p className="flex items-center gap-2"><Globe className="h-4 w-4 text-amber-400 shrink-0" /> westgodavari.ap.gov.in</p>
        </div>
      </div>

      <div className="border-t border-white/10 bg-navy-900/80">
        <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-16 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-400">
          <p>&copy; {new Date().getFullYear()} NyayaSetu &bull; West Godavari District Welfare Portal Prototype.</p>
          <p>{t.footer.disclaimer}</p>
        </div>
      </div>
    </footer>
  )
}

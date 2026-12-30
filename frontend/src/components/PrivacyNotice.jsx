import { ShieldCheck, Lock } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'

export function PrivacyNotice({ compact = false }) {
  const { t } = useLanguage()
  return (
    <div
      role="note"
      className="rounded-xl border border-blue-200 bg-gradient-to-r from-slate-50 via-blue-50/70 to-amber-50/40 p-4 mb-5 shadow-sm"
    >
      <div className="flex flex-col sm:flex-row sm:items-start gap-3">
        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-navy-800 px-3 py-1 text-[11px] font-bold text-white shadow-sm">
            <ShieldCheck className="h-3.5 w-3.5 text-amber-400" />
            {t.privacy.badge}
          </span>
        </div>
        <div className="text-xs leading-relaxed text-navy-900 space-y-1">
          <p className="font-medium flex items-start gap-1.5">
            <Lock className="h-3.5 w-3.5 text-navy-700 shrink-0 mt-0.5" />
            <span>{t.privacy.msg1}</span>
          </p>
          {!compact && <p className="text-slate-600 pl-5">{t.privacy.msg2}</p>}
        </div>
      </div>
    </div>
  )
}

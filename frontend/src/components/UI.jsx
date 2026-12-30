import { X, AlertCircle, CheckCircle2, Info, Loader2 } from 'lucide-react'

export function StatCard({ label, value, sub, icon: Icon, accent = 'orange' }) {
  const accentMap = {
    orange: 'bg-brand-peach text-amber-700 border-amber-200',
    navy: 'bg-slate-100 text-brand-ink border-slate-200',
    teal: 'bg-brand-peach text-amber-700 border-amber-200',
    amber: 'bg-amber-50 text-amber-800 border-amber-200',
    rose: 'bg-rose-50 text-rose-700 border-rose-200',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  }
  return (
    <div className="card p-5 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-muted">{label}</p>
        <p className="mt-1.5 text-2xl font-bold text-brand-ink truncate">{value}</p>
        {sub && <p className="mt-1 text-xs text-brand-muted">{sub}</p>}
      </div>
      {Icon && (
        <div className={`shrink-0 rounded-xl border p-2.5 ${accentMap[accent] || accentMap.orange}`}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
      )}
    </div>
  )
}

export function StatusBadge({ status }) {
  const raw = String(status || 'Unknown')
  const key = raw.toLowerCase().replaceAll('_', ' ')
  let cls = 'bg-slate-100 text-slate-700 border-slate-200'
  if (key.includes('very high') || key.includes('high priority')) cls = 'bg-rose-50 text-rose-700 border-rose-200'
  else if (key.includes('high')) cls = 'bg-orange-50 text-orange-700 border-orange-200'
  else if (key.includes('medium priority') || key.includes('moderate') || key.includes('pending') || key.includes('proposed') || key.includes('submitted') || key.includes('under'))
    cls = 'bg-brand-peach text-amber-800 border-amber-300'
  else if (key.includes('mismatch') || key.includes('ineligible') || key.includes('reject') || key.includes('dismiss') || key.includes('fail') || key.includes('flag'))
    cls = 'bg-rose-50 text-rose-700 border-rose-200'
  else if (key.includes('verified') || key.includes('eligible') || key.includes('approved') || key.includes('low priority') || key.includes('lower') || key.includes('pass') || key.includes('upheld'))
    cls = 'bg-emerald-50 text-emerald-700 border-emerald-200'
  else if (key.includes('appeal')) cls = 'bg-indigo-50 text-indigo-700 border-indigo-200'

  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${cls}`}>
      {raw.replaceAll('_', ' ')}
    </span>
  )
}

export function Alert({ type = 'info', title, children, className = '' }) {
  const map = {
    info: { cls: 'bg-brand-peach/70 border-amber-300 text-brand-ink', Icon: Info },
    error: { cls: 'bg-rose-50 border-rose-200 text-rose-800', Icon: AlertCircle },
    success: { cls: 'bg-emerald-50 border-emerald-200 text-emerald-800', Icon: CheckCircle2 },
    warning: { cls: 'bg-amber-50 border-amber-300 text-amber-900', Icon: AlertCircle },
  }
  const cfg = map[type] || map.info
  const Icon = cfg.Icon
  return (
    <div role="status" className={`flex gap-3 rounded-xl border p-3.5 text-sm ${cfg.cls} ${className}`}>
      <Icon className="h-5 w-5 shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold mb-0.5">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  )
}

export function LoadingState({ message = 'Loading...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 text-brand-muted">
      <Loader2 className="h-7 w-7 animate-spin text-amber-500 mb-3" />
      <p className="text-sm font-medium">{message}</p>
    </div>
  )
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="card p-10 text-center flex flex-col items-center">
      {Icon && (
        <div className="rounded-full bg-brand-peach p-3 text-amber-600 mb-3">
          <Icon className="h-6 w-6" aria-hidden="true" />
        </div>
      )}
      <h3 className="text-base font-semibold text-brand-ink">{title}</h3>
      {description && <p className="mt-1 text-sm text-brand-muted max-w-md">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-brand-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-brand-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Modal({ open, onClose, title, children, maxWidth = 'max-w-2xl' }) {
  if (!open) return null
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-brand-ink/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={`card w-full ${maxWidth} max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border-amber-200`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-amber-200 px-5 py-4 bg-brand-peach/60">
          <h2 className="text-lg font-bold text-brand-ink">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-brand-muted hover:bg-amber-200/50 hover:text-brand-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto p-5 bg-white">{children}</div>
      </div>
    </div>
  )
}

export function VulnerabilityBar({ score }) {
  const s = Math.max(0, Math.min(100, Number(score || 0)))
  const barCls =
    s >= 80 ? 'bg-rose-600' : s >= 62 ? 'bg-orange-500' : s >= 38 ? 'bg-amber-500' : 'bg-emerald-600'
  return (
    <div className="flex items-center gap-2.5">
      <div className="h-2 w-24 rounded-full bg-amber-100 overflow-hidden">
        <div className={`h-full rounded-full ${barCls}`} style={{ width: `${s}%` }} />
      </div>
      <span className="text-xs font-bold tabular-nums text-brand-ink">{s.toFixed(1)}</span>
    </div>
  )
}

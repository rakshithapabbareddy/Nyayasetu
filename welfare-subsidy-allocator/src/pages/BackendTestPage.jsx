import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, XCircle, RefreshCw, Server, Database, Globe, ArrowLeftRight } from 'lucide-react'
import axios from 'axios'
import { PublicHeader } from '../components/PublicHeader'
import { PublicFooter } from '../components/PublicFooter'

function StatusCard({ title, icon: Icon, connected, testing, detail, meta }) {
  const badgeCls = testing
    ? 'bg-amber-50 text-amber-800 border-amber-200'
    : connected
      ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
      : 'bg-rose-50 text-rose-700 border-rose-300'

  const borderCls = testing
    ? 'border-amber-200'
    : connected
      ? 'border-emerald-300'
      : 'border-rose-300'

  return (
    <div className={`card p-5 border-2 ${borderCls} flex flex-col justify-between gap-3`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="rounded-lg bg-slate-100 p-2.5 text-navy-900">
            <Icon className="h-5 w-5" />
          </div>
          <h2 className="text-base font-bold text-navy-900">{title}</h2>
        </div>
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${badgeCls}`}>
          {testing ? (
            'Checking...'
          ) : connected ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5" /> Connected
            </>
          ) : (
            <>
              <XCircle className="h-3.5 w-3.5" /> Disconnected
            </>
          )}
        </span>
      </div>
      <p className="text-xs text-slate-600">{detail}</p>
      {meta && (
        <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] font-mono text-slate-700">
          {meta}
        </div>
      )}
    </div>
  )
}

export function BackendTestPage() {
  const [testing, setTesting] = useState(true)
  const [lastChecked, setLastChecked] = useState(null)
  const [state, setState] = useState({
    frontend: { connected: true, detail: 'React + Vite frontend is loaded and responding in the browser.', meta: window.location.origin },
    backend: { connected: false, detail: 'Checking GET /health...', meta: '' },
    database: { connected: false, detail: 'Checking GET /api/connection-test...', meta: '' },
    apiComm: { connected: false, detail: 'Testing live Axios round-trip with CORS...', meta: '' },
  })

  const apiBase = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')
  const healthUrl = apiBase.startsWith('http')
    ? `${apiBase.replace(/\/api$/, '')}/health`
    : '/health'
  const connTestUrl = `${apiBase}/connection-test`

  const runChecks = useCallback(async () => {
    setTesting(true)
    const next = {
      frontend: {
        connected: true,
        detail: 'React + Vite frontend is loaded and executing JavaScript normally.',
        meta: `Origin: ${window.location.origin}`,
      },
      backend: { connected: false, detail: `Unable to reach ${healthUrl}.`, meta: '' },
      database: { connected: false, detail: 'Unable to verify database connection.', meta: '' },
      apiComm: { connected: false, detail: 'API round-trip failed.', meta: '' },
    }

    // 1. Python Backend Health (/health)
    const tHealth = performance.now()
    try {
      const hRes = await axios.get(healthUrl, { timeout: 5000 })
      const ms = (performance.now() - tHealth).toFixed(1)
      next.backend = {
        connected: hRes.status === 200 && hRes.data?.backend_connected === true,
        detail: `FastAPI backend responded with status "${hRes.data?.status}".`,
        meta: `GET ${healthUrl} → HTTP ${hRes.status} (${ms} ms) • ${hRes.data?.service}`,
      }
    } catch (err) {
      next.backend = {
        connected: false,
        detail: err?.message || `Python backend unreachable at ${healthUrl}.`,
        meta: 'Set VITE_API_BASE_URL in Vercel or start Uvicorn locally on port 8000.',
      }
    }

    // 2. Database & API Communication (/api/connection-test)
    const tApi = performance.now()
    try {
      const cRes = await axios.get(connTestUrl, { timeout: 5000 })
      const ms = (performance.now() - tApi).toFixed(1)
      const data = cRes.data || {}
      const tblSummary = Object.entries(data.tables_checked || {})
        .map(([k, v]) => `${k}=${v}`)
        .join(', ')

      next.database = {
        connected: Boolean(data.database_connected),
        detail: data.database_connected
          ? `Successfully executed SELECT 1 on ${data.db_dialect.toUpperCase()} database.`
          : data.error || 'Database query failed.',
        meta: data.database_connected
          ? `dialect=${data.db_dialect} • latency=${data.db_latency_ms} ms${tblSummary ? ` • ${tblSummary}` : ''}`
          : String(data.error || 'Disconnected'),
      }

      next.apiComm = {
        connected: cRes.status === 200 && Boolean(data.backend_connected),
        detail: 'Frontend successfully communicated with FastAPI backend over JSON API.',
        meta: `GET ${connTestUrl} → HTTP ${cRes.status} (${ms} ms) • CORS origins: ${(data.cors_origins || []).join(', ')}`,
      }
    } catch (err) {
      next.apiComm = {
        connected: false,
        detail: err?.message || 'Frontend-to-backend API request failed.',
        meta: 'Check VITE_API_BASE_URL and FastAPI CORS_ORIGINS configuration.',
      }
      next.database = {
        connected: false,
        detail: `Could not reach ${connTestUrl} to verify database.`,
        meta: 'Backend unreachable',
      }
    }

    setState(next)
    setLastChecked(new Date().toLocaleTimeString())
    setTesting(false)
  }, [connTestUrl, healthUrl])

  useEffect(() => {
    runChecks()
  }, [runChecks])

  const allOk =
    state.frontend.connected &&
    state.backend.connected &&
    state.database.connected &&
    state.apiComm.connected

  return (
    <div className="min-h-screen bg-[#F4F7FB] flex flex-col">
      <PublicHeader />
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900">Backend Connection Test</h1>
            <p className="text-sm text-slate-600 mt-1">
              Live connectivity diagnostics across Frontend, Python Backend (FastAPI), Database, and API Communication.
            </p>
          </div>
          <button
            type="button"
            onClick={runChecks}
            disabled={testing}
            className="btn-ink text-xs py-2.5 px-4 shrink-0"
          >
            <RefreshCw className={`h-4 w-4 ${testing ? 'animate-spin' : ''}`} />
            {testing ? 'Testing...' : 'Re-test Connection'}
          </button>
        </div>

        <div
          className={`rounded-xl border-2 px-5 py-4 text-sm font-bold flex flex-wrap items-center justify-between gap-2 ${
            testing
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : allOk
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : 'bg-rose-50 border-rose-300 text-rose-800'
          }`}
        >
          <span>
            {testing
              ? 'Running live connectivity checks...'
              : allOk
                ? 'All systems are Connected and responding normally.'
                : 'One or more services are Disconnected. Review details below.'}
          </span>
          {lastChecked && <span className="text-xs font-mono font-normal">Last checked: {lastChecked}</span>}
        </div>

        <div className="grid sm:grid-cols-2 gap-5">
          <StatusCard title="Frontend" icon={Globe} testing={testing} {...state.frontend} />
          <StatusCard title="Python Backend" icon={Server} testing={testing} {...state.backend} />
          <StatusCard title="Database" icon={Database} testing={testing} {...state.database} />
          <StatusCard title="API Communication" icon={ArrowLeftRight} testing={testing} {...state.apiComm} />
        </div>
      </main>
      <PublicFooter />
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Bell, LogOut, Menu, X, CheckCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { api } from '../services/api'
import { BrandLogo } from '../components/BrandLogo'
import { LanguageToggle } from '../components/PublicHeader'
import { PrivacyNotice } from '../components/PrivacyNotice'

export function PortalLayout({ title, badgeLabel, navItems }) {
  const { user, logout } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [notesOpen, setNotesOpen] = useState(false)
  const [notifications, setNotifications] = useState([])

  const loadNotifications = () => {
    api.get('/notifications').then((r) => setNotifications(r.data)).catch(() => {})
  }

  useEffect(() => {
    loadNotifications()
    const timer = setInterval(loadNotifications, 30000)
    return () => clearInterval(timer)
  }, [])

  const unreadCount = notifications.filter((n) => !n.is_read).length

  const markAllRead = async () => {
    await api.put('/notifications/read-all')
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })))
  }

  const handleLogout = () => {
    logout()
    navigate('/')
  }

  const identifier = user?.person_id || user?.employee_id || user?.email

  return (
    <div className="min-h-screen flex bg-[#F5F3FF]">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Modern Light Lavender & Purple Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-violet-100 flex flex-col transition-transform lg:translate-x-0 lg:static shadow-sm ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-1 bg-gradient-to-r from-violet-600 via-purple-500 to-indigo-600" />
        <div className="flex items-center justify-between px-4 py-4 border-b border-violet-100">
          <Link to="/" className="flex flex-col items-start gap-1.5">
            <BrandLogo className="h-11 w-auto" />
            <span className="inline-flex rounded-full bg-violet-100 border border-violet-200 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-violet-800">
              {badgeLabel}
            </span>
          </Link>
          <button
            type="button"
            className="lg:hidden rounded p-1 text-slate-500 hover:text-navy-900"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label={title}>
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    isActive
                      ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-sm'
                      : 'text-slate-700 hover:bg-violet-50 hover:text-violet-900'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.labelKey ? item.label : item.label}</span>
              </NavLink>
            )
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 bg-slate-50">
          <div className="mb-3 rounded-lg bg-white border border-slate-200 px-3 py-2.5">
            <p className="text-xs font-bold text-navy-900 truncate">{user?.full_name}</p>
            <p className="text-[11px] font-mono text-orange-700 truncate">{identifier}</p>
            <p className="text-[10px] text-slate-500 mt-0.5">
              West Godavari, AP {user?.mandal ? `• ${user.mandal}` : ''}
            </p>
          </div>
          <button type="button" onClick={handleLogout} className="w-full btn-secondary text-xs py-2">
            <LogOut className="h-4 w-4" />
            {t.nav.signOut}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg border border-slate-300 p-2 text-navy-900 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="text-sm font-bold text-navy-900 truncate">{title}</p>
              <p className="hidden sm:block text-[11px] text-slate-500 truncate">{t.brandSub}</p>
            </div>
          </div>

          <div className="relative flex items-center gap-2.5">
            <LanguageToggle compact />
            <button
              type="button"
              onClick={() => setNotesOpen((v) => !v)}
              aria-label="Notifications"
              className="relative rounded-lg border border-slate-300 bg-white p-2 text-navy-800 hover:bg-slate-100"
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {notesOpen && (
              <div className="absolute right-0 top-12 w-80 sm:w-96 card shadow-xl z-50 overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50">
                  <span className="text-sm font-bold text-navy-900">Notifications</span>
                  {unreadCount > 0 && (
                    <button type="button" onClick={markAllRead} className="inline-flex items-center gap-1 text-xs font-semibold text-navy-800 hover:underline">
                      <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                  {notifications.length === 0 ? (
                    <p className="p-5 text-center text-xs text-slate-500">No notifications yet.</p>
                  ) : (
                    notifications.map((n) => (
                      <div key={n.id} className={`p-3.5 text-xs ${n.is_read ? 'bg-white' : 'bg-blue-50/60'}`}>
                        <p className="font-semibold text-navy-900">{n.title}</p>
                        <p className="mt-1 text-slate-600">{n.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto pb-24">
          {user?.role === 'citizen' && <PrivacyNotice />}
          <Outlet />
        </main>
      </div>
    </div>
  )
}

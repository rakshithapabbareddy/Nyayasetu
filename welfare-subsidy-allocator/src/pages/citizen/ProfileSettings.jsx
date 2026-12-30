import { useState } from 'react'
import { Save } from 'lucide-react'
import { api } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { Alert, PageHeader } from '../../components/UI'

export function ProfileSettings() {
  const { user, refreshUser } = useAuth()
  const [form, setForm] = useState({
    full_name: user?.full_name || '',
    phone: user?.phone || '',
    address: user?.address || '',
    date_of_birth: user?.date_of_birth || '',
  })
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    setMsg('')
    setErr('')
    try {
      await api.put('/auth/profile', {
        full_name: form.full_name,
        phone: user?.role === 'citizen' ? form.phone : undefined,
        address: user?.role === 'citizen' ? form.address : undefined,
        date_of_birth: user?.role === 'citizen' && form.date_of_birth ? form.date_of_birth : undefined,
      })
      await refreshUser()
      setMsg('Profile updated successfully.')
    } catch (error) {
      setErr(error.response?.data?.detail || 'Could not update profile.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-2xl">
      <PageHeader
        title="Profile & Settings"
        subtitle={`${user?.person_id || user?.employee_id} • ${user?.email}`}
      />
      {msg && <Alert type="success" className="mb-4">{msg}</Alert>}
      {err && <Alert type="error" className="mb-4">{err}</Alert>}

      <form onSubmit={handleSave} className="card p-6 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="label-text" htmlFor="p-name">Full Name</label>
            <input id="p-name" className="input-field" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          </div>
          {user?.role === 'citizen' && (
            <>
              <div>
                <label className="label-text" htmlFor="p-phone">Phone</label>
                <input id="p-phone" className="input-field" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div>
                <label className="label-text" htmlFor="p-dob">Date of Birth</label>
                <input id="p-dob" type="date" className="input-field" value={form.date_of_birth} onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <label className="label-text" htmlFor="p-addr">Address</label>
                <textarea id="p-addr" rows={2} className="input-field" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </div>
            </>
          )}
        </div>
        <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600 grid sm:grid-cols-2 gap-2">
          <p><strong>Identifier:</strong> <span className="font-mono">{user?.person_id || user?.employee_id}</span></p>
          <p><strong>Role:</strong> <span className="capitalize">{user?.role}</span></p>
          <p><strong>District Scope:</strong> {user?.district}</p>
          <p><strong>State:</strong> {user?.state}</p>
        </div>
        <button type="submit" disabled={saving} className="btn-teal">
          <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </form>
    </div>
  )
}

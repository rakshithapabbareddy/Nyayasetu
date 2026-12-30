import { useEffect, useState } from 'react'
import { Edit3, Wallet } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api, formatINR } from '../../services/api'
import { Alert, LoadingState, Modal, PageHeader } from '../../components/UI'

export function BudgetsPage() {
  const [districts, setDistricts] = useState([])
  const [schemeBudgets, setSchemeBudgets] = useState([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState({})
  const [msg, setMsg] = useState('')

  const load = () => {
    setLoading(true)
    Promise.all([api.get('/budgets/districts'), api.get('/budgets/schemes')])
      .then(([d, s]) => {
        setDistricts(d.data)
        setSchemeBudgets(s.data)
      })
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  const openEditScheme = (sb) => {
    setEditing(sb)
    setForm({
      available_budget: sb.available_budget,
      min_assistance: sb.min_assistance,
      max_assistance: sb.max_assistance,
      max_beneficiaries: sb.max_beneficiaries || 25,
    })
  }

  const saveScheme = async (e) => {
    e.preventDefault()
    await api.put(`/budgets/schemes/${editing.id}`, {
      available_budget: Number(form.available_budget),
      min_assistance: Number(form.min_assistance),
      max_assistance: Number(form.max_assistance),
      max_beneficiaries: Number(form.max_beneficiaries),
    })
    setMsg(`Updated budget & assistance caps for ${editing.scheme_name} (${editing.district}).`)
    setEditing(null)
    load()
  }

  if (loading) return <LoadingState message="Loading district & scheme budgets..." />

  return (
    <div>
      <PageHeader
        title="District & Scheme Budget Management"
        subtitle="Configure available welfare funds and hard per-family assistance limits enforced by both optimizers."
      />

      {msg && <Alert type="success" className="mb-4">{msg}</Alert>}

      <div className="grid md:grid-cols-3 gap-4 mb-6">
        {districts.map((d) => (
          <div key={d.id} className="card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-navy-900">{d.district}</h2>
              <Wallet className="h-5 w-5 text-tealx-600" />
            </div>
            <p className="text-xs text-slate-500 mb-3">FY {d.fiscal_year}</p>
            <div className="space-y-1 text-xs">
              <p className="flex justify-between"><span>Total Pool:</span><strong>{formatINR(d.total_budget)}</strong></p>
              <p className="flex justify-between"><span>Allocated:</span><span>{formatINR(d.allocated_budget)}</span></p>
              <p className="flex justify-between"><span>Remaining:</span><strong className="text-tealx-700">{formatINR(d.remaining_budget)}</strong></p>
              <p className="flex justify-between"><span>Contingency Reserve:</span><span>{formatINR(d.reserved_contingency)}</span></p>
            </div>
          </div>
        ))}
      </div>

      <div className="card p-6 mb-6">
        <h2 className="text-base font-bold text-navy-900 mb-4">Scheme-Wise Budget Availability</h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={schemeBudgets}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="scheme_code" tick={{ fontSize: 11 }} />
              <YAxis tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v) => formatINR(v)} />
              <Legend />
              <Bar dataKey="available_budget" name="Available Pool" fill="#0F2942" radius={[4, 4, 0, 0]} />
              <Bar dataKey="remaining_budget" name="Remaining" fill="#0E7C7B" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="table-scroll">
          <table className="w-full text-left text-xs">
            <thead className="bg-navy-900 text-white uppercase tracking-wide">
              <tr>
                <th className="px-4 py-3">District</th>
                <th className="px-4 py-3">Scheme</th>
                <th className="px-4 py-3">Available</th>
                <th className="px-4 py-3">Allocated</th>
                <th className="px-4 py-3">Remaining</th>
                <th className="px-4 py-3">Min / Max Grant</th>
                <th className="px-4 py-3">Cap</th>
                <th className="px-4 py-3 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {schemeBudgets.map((sb) => (
                <tr key={sb.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold">{sb.district}</td>
                  <td className="px-4 py-3">{sb.scheme_name}</td>
                  <td className="px-4 py-3">{formatINR(sb.available_budget)}</td>
                  <td className="px-4 py-3">{formatINR(sb.allocated_budget)}</td>
                  <td className="px-4 py-3 font-semibold text-tealx-700">{formatINR(sb.remaining_budget)}</td>
                  <td className="px-4 py-3">{formatINR(sb.min_assistance)} – {formatINR(sb.max_assistance)}</td>
                  <td className="px-4 py-3">{sb.max_beneficiaries || '—'}</td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => openEditScheme(sb)} className="btn-secondary text-[11px] py-1 px-2.5">
                      <Edit3 className="h-3.5 w-3.5" /> Update
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={`Edit Budget: ${editing?.scheme_name}`} maxWidth="max-w-md">
        <form onSubmit={saveScheme} className="space-y-4">
          <div>
            <label className="label-text" htmlFor="b-avail">Available Budget (INR)</label>
            <input id="b-avail" type="number" min="0" required className="input-field" value={form.available_budget} onChange={(e) => setForm({ ...form, available_budget: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-text" htmlFor="b-min">Min Assistance</label>
              <input id="b-min" type="number" min="0" required className="input-field" value={form.min_assistance} onChange={(e) => setForm({ ...form, min_assistance: e.target.value })} />
            </div>
            <div>
              <label className="label-text" htmlFor="b-max">Max Assistance</label>
              <input id="b-max" type="number" min="1" required className="input-field" value={form.max_assistance} onChange={(e) => setForm({ ...form, max_assistance: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label-text" htmlFor="b-cap">Max Beneficiaries</label>
            <input id="b-cap" type="number" min="1" required className="input-field" value={form.max_beneficiaries} onChange={(e) => setForm({ ...form, max_beneficiaries: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-teal">Save Budget</button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

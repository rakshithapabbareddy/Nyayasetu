import { useEffect, useState } from 'react'
import { Atom, Play, ShieldCheck, AlertTriangle } from 'lucide-react'
import { api, formatINR } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { Alert, PageHeader, StatCard, StatusBadge, VulnerabilityBar } from '../../components/UI'

export function QuantumOptPage() {
  const { user } = useAuth()
  const [schemes, setSchemes] = useState([])
  const [district, setDistrict] = useState('West Godavari')
  const [schemeId, setSchemeId] = useState('')
  const [budgetLimit, setBudgetLimit] = useState('90000')
  const [maxApplicants, setMaxApplicants] = useState('4')
  const [reps, setReps] = useState('1')
  const [penaltyScale, setPenaltyScale] = useState('1.5')
  const [run, setRun] = useState(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')

  useEffect(() => {
    api.get('/schemes').then((r) => setSchemes(r.data))
    api.get('/optimization/runs?method=qaoa').then((r) => {
      if (r.data.length > 0) {
        api.get(`/optimization/runs/${r.data[0].id}`).then((d) => setRun(d.data))
      }
    })
  }, [])

  const runQaoa = async () => {
    setRunning(true)
    setError('')
    setMsg('')
    try {
      const res = await api.post('/optimization/quantum', {
        district,
        scheme_id: schemeId ? Number(schemeId) : null,
        budget_limit: Number(budgetLimit),
        max_applicants: Number(maxApplicants),
        reps: Number(reps),
        maxiter: 50,
        penalty_scale: Number(penaltyScale),
      })
      setRun(res.data)
      setMsg(`Qiskit QAOA (StatevectorSampler Simulator) completed in ${res.data.execution_time_ms.toFixed(1)} ms.`)
    } catch (err) {
      setError(err.response?.data?.detail || 'QAOA execution failed.')
    } finally {
      setRunning(false)
    }
  }

  const qm = run?.quantum_metadata || {}
  const val = run?.validation_report || {}

  return (
    <div>
      <PageHeader
        title="Quantum Optimization — IBM Qiskit & QAOA"
        subtitle="Independent QUBO → Ising → QAOA pipeline executed on a local quantum simulator with strict post-run constraint validation."
      />

      <Alert type="warning" title="Simulator Mode — No Quantum Advantage Claimed" className="mb-5 text-xs">
        This module is completely decoupled from NAYANA vulnerability scoring and runs on Qiskit&rsquo;s <strong>StatevectorSampler local simulator</strong> over a compact prioritized sub-problem. Invalid quantum samples are explicitly rejected and deterministically repaired before display.
      </Alert>

      {error && <Alert type="error" className="mb-4">{error}</Alert>}
      {msg && <Alert type="success" className="mb-4">{msg}</Alert>}

      <div className="card p-5 mb-6 grid sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end">
        <div>
          <label className="label-text" htmlFor="q-dist">District</label>
          <select id="q-dist" className="input-field" value={district} onChange={(e) => setDistrict(e.target.value)}>
            <option value="West Godavari">West Godavari</option>
          </select>
        </div>
        <div>
          <label className="label-text" htmlFor="q-scheme">Scheme</label>
          <select id="q-scheme" className="input-field" value={schemeId} onChange={(e) => setSchemeId(e.target.value)}>
            <option value="">All Schemes</option>
            {schemes.map((s) => <option key={s.id} value={s.id}>{s.code}</option>)}
          </select>
        </div>
        <div>
          <label className="label-text" htmlFor="q-bud">Budget (INR)</label>
          <input id="q-bud" type="number" min="10000" className="input-field" value={budgetLimit} onChange={(e) => setBudgetLimit(e.target.value)} />
        </div>
        <div>
          <label className="label-text" htmlFor="q-n">Applicants (2–6)</label>
          <select id="q-n" className="input-field" value={maxApplicants} onChange={(e) => setMaxApplicants(e.target.value)}>
            <option value="3">3 Applicants</option>
            <option value="4">4 Applicants</option>
            <option value="5">5 Applicants</option>
            <option value="6">6 Applicants</option>
          </select>
        </div>
        <div>
          <label className="label-text" htmlFor="q-reps">QAOA Depth (p)</label>
          <select id="q-reps" className="input-field" value={reps} onChange={(e) => setReps(e.target.value)}>
            <option value="1">p = 1 layer</option>
            <option value="2">p = 2 layers</option>
          </select>
        </div>
        <button type="button" disabled={running} onClick={runQaoa} className="btn-teal w-full">
          <Play className="h-4 w-4" /> {running ? 'Simulating...' : 'Run QAOA'}
        </button>
      </div>

      {run && (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
            <StatCard label="Qubits Used" value={`${qm.n_qubits ?? '—'} qubits`} sub={`${qm.n_decision_vars} decision + ${qm.n_slack_vars} slack`} icon={Atom} accent="navy" />
            <StatCard label="Allocated (Validated)" value={formatINR(run.total_allocated)} sub={`${run.budget_utilization_pct}% of ${formatINR(run.budget_limit)}`} icon={ShieldCheck} accent="teal" />
            <StatCard label="Execution Time" value={`${run.execution_time_ms.toFixed(1)} ms`} sub={`Raw valid: ${val.raw_valid ? 'YES' : 'NO (Repaired)'}`} icon={Atom} accent={val.raw_valid ? 'emerald' : 'amber'} />
            <StatCard label="Final Constraint Check" value={run.constraints_valid ? 'PASS' : 'FAIL'} sub={`Best bitstring: ${qm.best_bitstring || '—'}`} icon={val.repaired ? AlertTriangle : ShieldCheck} accent={run.constraints_valid ? 'emerald' : 'rose'} />
          </div>

          <div className="grid lg:grid-cols-2 gap-6 mb-6">
            <div className="card p-5 text-xs space-y-3">
              <h2 className="text-sm font-bold text-navy-900">QUBO &amp; Ising Metadata</h2>
              <div className="rounded-lg bg-slate-900 text-tealx-100 p-3 font-mono text-[11px] overflow-x-auto">
                {qm.qubo_formula}
              </div>
              <div className="grid grid-cols-2 gap-2 text-slate-700">
                <p><strong>Backend:</strong> Local Simulator</p>
                <p><strong>Optimizer:</strong> {qm.classical_optimizer}</p>
                <p><strong>Eigenvalue:</strong> {qm.eigenvalue}</p>
                <p><strong>Penalty P:</strong> {qm.penalty_factor}</p>
                <p><strong>Decision Bits:</strong> [{(qm.decision_bits || []).join(', ')}]</p>
                <p><strong>Optimal Params:</strong> [{(qm.optimal_params || []).join(', ')}]</p>
              </div>
              {val.repair_actions?.length > 0 && (
                <Alert type="warning" title="Independent Validator Repair Log">
                  {val.repair_actions.map((act, i) => <p key={i}>• {act}</p>)}
                </Alert>
              )}
            </div>

            <div className="card p-5 text-xs">
              <h2 className="text-sm font-bold text-navy-900 mb-3">Top QAOA Sampled Bitstrings</h2>
              <div className="space-y-2 mb-4">
                {(qm.top_samples || []).map((s, idx) => (
                  <div key={idx} className="flex items-center gap-3">
                    <span className="font-mono font-semibold text-navy-900 w-24">|{s.bitstring}⟩</span>
                    <div className="flex-1 h-2.5 bg-slate-200 rounded-full overflow-hidden">
                      <div className="h-full bg-tealx-600" style={{ width: `${Math.min(100, s.probability * 100)}%` }} />
                    </div>
                    <span className="w-14 text-right font-semibold">{(s.probability * 100).toFixed(1)}%</span>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-500">{qm.simulator_disclaimer}</p>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h2 className="text-sm font-bold text-navy-900">QAOA Sub-Problem Allocations ({run.run_code})</h2>
              <StatusBadge status={run.constraints_valid ? 'PASS' : 'FAIL'} />
            </div>
            <div className="table-scroll">
              <table className="w-full text-left text-xs">
                <thead className="bg-navy-900 text-white uppercase tracking-wide">
                  <tr>
                    <th className="px-4 py-3">Family ID</th>
                    <th className="px-4 py-3">NAYANA</th>
                    <th className="px-4 py-3">Requested</th>
                    <th className="px-4 py-3">Raw QAOA</th>
                    <th className="px-4 py-3">Validated Grant</th>
                    <th className="px-4 py-3">Repaired?</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(run.allocations || [])
                    .filter((a) => (qm.subproblem_application_ids || []).includes(a.application_id))
                    .map((a) => (
                      <tr key={a.id}>
                        <td className="px-4 py-2.5 font-mono font-semibold">{a.family_code}</td>
                        <td className="px-4 py-2.5"><VulnerabilityBar score={a.vulnerability_score} /></td>
                        <td className="px-4 py-2.5">{formatINR(a.requested_amount)}</td>
                        <td className="px-4 py-2.5">{formatINR(a.raw_quantum_amount)}</td>
                        <td className="px-4 py-2.5 font-bold text-tealx-700">{formatINR(a.recommended_amount)}</td>
                        <td className="px-4 py-2.5"><StatusBadge status={a.was_repaired ? 'Repaired' : 'Valid'} /></td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

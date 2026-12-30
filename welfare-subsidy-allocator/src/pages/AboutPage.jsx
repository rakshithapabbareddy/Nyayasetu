import { Link } from 'react-router-dom'
import { BrainCircuit, ShieldCheck, Cpu, Atom, Database, ArrowRight } from 'lucide-react'
import { PublicHeader } from '../components/PublicHeader'
import { PublicFooter } from '../components/PublicFooter'
import { BrandLogo } from '../components/BrandLogo'

export function AboutPage() {
  return (
    <div className="min-h-screen bg-brand-cream">
      <PublicHeader />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
        <div className="card p-8 flex flex-col md:flex-row items-center gap-8 bg-white">
          <BrandLogo className="h-36 w-auto" />
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-amber-600">About NyayaSetu</span>
            <h1 className="text-3xl font-extrabold text-brand-ink mt-1">
              Bridging Vulnerability and Welfare Through Equity-First AI
            </h1>
            <p className="mt-3 text-sm text-brand-muted leading-relaxed">
              NyayaSetu is an AI-powered and quantum-assisted welfare subsidy allocation platform designed
              specifically for <strong>West Godavari District, Andhra Pradesh</strong>. It moves beyond
              rigid single-threshold income cutoffs by evaluating multidimensional family circumstances
              while keeping final verification and subsidy authority firmly with authorized government officers.
            </p>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-5">
          {[
            { icon: BrainCircuit, title: 'NAYANA Multidimensional AI', text: 'Evaluates income relative to earning members, dependants, single-earner risk, ongoing medical expenses, all 5 PwBD categories & UDID, employment stability, housing, and existing benefits.' },
            { icon: ShieldCheck, title: 'Mandatory Human Oversight', text: 'AI never marks documents as Verified and never approves or rejects subsidies independently. Citizens always confirm their complete profile before scoring.' },
            { icon: Cpu, title: 'Google OR-Tools Optimization', text: 'Exact CP-SAT integer programming distributes limited district and scheme budgets while enforcing hard budget caps and eligibility boundaries.' },
            { icon: Atom, title: 'IBM Qiskit QAOA (Simulator)', text: 'Decoupled QUBO → Ising → QAOA experimental module running on a local statevector simulator with independent constraint validation and honest benchmarking.' },
          ].map((c) => {
            const Icon = c.icon
            return (
              <div key={c.title} className="card p-6">
                <div className="inline-flex rounded-xl bg-brand-peach p-2.5 text-amber-700 mb-3"><Icon className="h-5 w-5" /></div>
                <h2 className="font-bold text-brand-ink text-base">{c.title}</h2>
                <p className="mt-1.5 text-xs text-brand-muted leading-relaxed">{c.text}</p>
              </div>
            )
          })}
        </div>

        <div className="card p-6 bg-brand-peach/60 border-amber-300 text-xs space-y-2">
          <h2 className="text-sm font-bold text-brand-ink flex items-center gap-2"><Database className="h-4 w-4 text-amber-600" /> Official vs. Synthetic Data Notice</h2>
          <p className="text-brand-ink"><strong>Official Reference Data:</strong> West Godavari revenue divisions, 20 mandals, 5 municipalities, Akividu Nagar Panchayat, 8 government hospitals (westgodavari.ap.gov.in), and authentic AP/Central welfare scheme descriptions.</p>
          <p className="text-brand-ink"><strong>Synthetic Prototype Data:</strong> All 105 sample family profiles, income figures, UDID/medical numbers, and verification states are synthetic demonstration records—never presented as real government beneficiaries or live API verifications.</p>
          <div className="pt-2">
            <Link to="/check-eligibility" className="btn-primary text-xs">Try Multidimensional Self-Check <ArrowRight className="h-3.5 w-3.5" /></Link>
          </div>
        </div>
      </div>
      <PublicFooter />
    </div>
  )
}

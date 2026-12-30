import { useEffect, useState } from 'react'
import { MapPin, Building2, Phone, Mail, HelpCircle } from 'lucide-react'
import { api } from '../services/api'
import { PublicHeader } from '../components/PublicHeader'
import { PublicFooter } from '../components/PublicFooter'

export function ContactHelpPage() {
  const [hospitals, setHospitals] = useState([])

  useEffect(() => {
    api.get('/locations/hospitals').then((r) => setHospitals(r.data.hospitals || [])).catch(() => {})
  }, [])

  return (
    <div className="min-h-screen bg-brand-cream">
      <PublicHeader />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-amber-600">Citizen Support &amp; Directory</span>
          <h1 className="text-3xl font-extrabold text-brand-ink mt-1">Contact, Help &amp; West Godavari Hospitals</h1>
          <p className="mt-1 text-sm text-brand-muted">
            Official secondary public hospital reference list for government medical certificate verification in West Godavari District.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          <div className="card p-5 text-xs space-y-1">
            <MapPin className="h-5 w-5 text-amber-600 mb-2" />
            <p className="font-bold text-brand-ink text-sm">District Welfare Office</p>
            <p className="text-brand-muted">Collectorate Complex, Bhimavaram, West Godavari, Andhra Pradesh — 534201</p>
          </div>
          <div className="card p-5 text-xs space-y-1">
            <Phone className="h-5 w-5 text-amber-600 mb-2" />
            <p className="font-bold text-brand-ink text-sm">Citizen Helpdesk (Prototype)</p>
            <p className="text-brand-muted">Toll-Free Demo Reference: 1902 (AP Citizen Helpline)</p>
            <p className="text-brand-muted">Mon–Sat, 10:00 AM – 5:00 PM IST</p>
          </div>
          <div className="card p-5 text-xs space-y-1">
            <Mail className="h-5 w-5 text-amber-600 mb-2" />
            <p className="font-bold text-brand-ink text-sm">Grievance &amp; Support</p>
            <p className="text-brand-muted">Local Grama / Ward Sachivalayam Welfare Desk</p>
            <p className="text-brand-muted">Use the floating AI Assistant anytime on this site.</p>
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="px-5 py-4 bg-brand-peach/60 border-b border-amber-200 flex items-center gap-2">
            <Building2 className="h-5 w-5 text-amber-700" />
            <h2 className="text-base font-bold text-brand-ink">West Godavari Government Hospitals Directory</h2>
          </div>
          <div className="table-scroll">
            <table className="w-full text-left text-xs">
              <thead className="bg-brand-peach text-brand-ink uppercase tracking-wide border-b border-amber-200">
                <tr>
                  <th className="px-4 py-3">Hospital Name</th>
                  <th className="px-4 py-3">Facility Type</th>
                  <th className="px-4 py-3">Mandal</th>
                  <th className="px-4 py-3">Issuing Authority</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-amber-100">
                {hospitals.map((h) => (
                  <tr key={h.id} className="hover:bg-brand-cream">
                    <td className="px-4 py-3 font-semibold text-brand-ink">{h.name}</td>
                    <td className="px-4 py-3">{h.facility_type}</td>
                    <td className="px-4 py-3">{h.mandal}</td>
                    <td className="px-4 py-3 text-brand-muted">{h.authority}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card p-6 space-y-3 text-xs">
          <h2 className="text-base font-bold text-brand-ink flex items-center gap-2"><HelpCircle className="h-5 w-5 text-amber-600" /> Frequently Asked Questions</h2>
          <p><strong>What if I do not have a ration card?</strong> You are never automatically rejected. Upload your Income Certificate in Step 3 of Family Registration.</p>
          <p><strong>Does NAYANA AI mark my documents Verified?</strong> No. Only an authorized West Godavari government welfare officer can verify your documents.</p>
          <p><strong>Why can&rsquo;t I enter how much subsidy money I want?</strong> NyayaSetu prevents self-selected demands so limited budgets are allocated fairly based on multidimensional need, scheme rules, and officer review.</p>
        </div>
      </div>
      <PublicFooter />
    </div>
  )
}

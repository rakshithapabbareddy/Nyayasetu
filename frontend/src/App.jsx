import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import {
  BrainCircuit,
  Cpu,
  FileCheck2,
  FileSearch,
  FileSpreadsheet,
  FileText,
  Home,
  LayoutDashboard,
  Scale,
  Search,
  Settings,
  BadgeIndianRupee,
  Users,
  Wallet,
} from 'lucide-react'
import { AuthProvider } from './context/AuthContext'
import { LanguageProvider, useLanguage } from './context/LanguageContext'
import { ProtectedRoute } from './components/ProtectedRoute'
import { FloatingAssistant } from './components/FloatingAssistant'
import { PortalLayout } from './layouts/PortalLayout'

import { LandingPage } from './pages/LandingPage'
import { AboutPage } from './pages/AboutPage'
import { SchemesPage } from './pages/SchemesPage'
import { CheckEligibilityPage } from './pages/CheckEligibilityPage'
import { ContactHelpPage } from './pages/ContactHelpPage'
import { BackendTestPage } from './pages/BackendTestPage'
import { CitizenLogin } from './pages/CitizenLogin'
import { CitizenRegister } from './pages/CitizenRegister'
import { OfficerLogin } from './pages/OfficerLogin'

import { CitizenDashboard } from './pages/citizen/CitizenDashboard'
import { FamilyRegistration } from './pages/citizen/FamilyRegistration'
import { WelfareApply } from './pages/citizen/WelfareApply'
import { MyApplications } from './pages/citizen/MyApplications'
import { ProfileSettings } from './pages/citizen/ProfileSettings'

import { OfficerDashboard } from './pages/officer/OfficerDashboard'
import { HouseholdSearchPage } from './pages/officer/HouseholdSearchPage'
import { DocumentVerificationPage } from './pages/officer/DocumentVerificationPage'
import { ApplicantsPage } from './pages/officer/ApplicantsPage'
import { VulnerabilityPage } from './pages/officer/VulnerabilityPage'
import { EligibilityPage } from './pages/officer/EligibilityPage'
import { BudgetsPage } from './pages/officer/BudgetsPage'
import { ClassicalOptPage } from './pages/officer/ClassicalOptPage'
import { ApprovedSubsidiesPage } from './pages/officer/ApprovedSubsidiesPage'
import { ReportsPage } from './pages/officer/ReportsPage'

function AppRoutes() {
  const { t } = useLanguage()

  const citizenNav = [
    { to: '/citizen/dashboard', label: t.citizenNav.dashboard, icon: LayoutDashboard },
    { to: '/citizen/family', label: t.citizenNav.family, icon: Home },
    { to: '/citizen/apply', label: t.citizenNav.apply, icon: FileText },
    { to: '/citizen/applications', label: t.citizenNav.applications, icon: Scale },
    { to: '/citizen/profile', label: t.citizenNav.profile, icon: Settings },
  ]

  // 12 Government Officer Sidebar Items + Logout button in sidebar footer = 13 items
  const officerNav = [
    { to: '/officer/dashboard', label: t.officerNav.dashboard, icon: LayoutDashboard },
    { to: '/officer/households', label: t.officerNav.households, icon: Search },
    { to: '/officer/document-verification', label: t.officerNav.docVerify, icon: FileSearch },
    { to: '/officer/vulnerability', label: t.officerNav.vulnerability, icon: BrainCircuit },
    { to: '/officer/applicants', label: t.officerNav.applicants, icon: Users },
    { to: '/officer/eligibility', label: t.officerNav.eligibility, icon: FileCheck2 },
    { to: '/officer/budgets', label: t.officerNav.budgets, icon: Wallet },
    { to: '/officer/classical', label: t.officerNav.classical, icon: Cpu },
    { to: '/officer/subsidies', label: t.officerNav.subsidies, icon: BadgeIndianRupee },
    { to: '/officer/reports', label: t.officerNav.reports, icon: FileSpreadsheet },
    { to: '/officer/profile', label: t.officerNav.profile, icon: Settings },
  ]

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/schemes" element={<SchemesPage />} />
        <Route path="/check-eligibility" element={<CheckEligibilityPage />} />
        <Route path="/contact" element={<ContactHelpPage />} />
        <Route path="/backend-test" element={<BackendTestPage />} />
        <Route path="/login/citizen" element={<CitizenLogin />} />
        <Route path="/register/citizen" element={<CitizenRegister />} />
        <Route path="/login/officer" element={<OfficerLogin />} />

        <Route
          path="/citizen"
          element={
            <ProtectedRoute allowedRoles={['citizen']}>
              <PortalLayout title={t.citizenNav.dashboard} badgeLabel={t.nav.citizenLogin} navItems={citizenNav} />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<CitizenDashboard />} />
          <Route path="family" element={<FamilyRegistration />} />
          <Route path="apply" element={<WelfareApply />} />
          <Route path="applications" element={<MyApplications />} />
          <Route path="profile" element={<ProfileSettings />} />
        </Route>

        <Route
          path="/officer"
          element={
            <ProtectedRoute allowedRoles={['officer', 'admin']}>
              <PortalLayout title="Government Welfare Portal" badgeLabel={t.nav.officerLogin} navItems={officerNav} />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<OfficerDashboard />} />
          <Route path="households" element={<HouseholdSearchPage />} />
          <Route path="document-verification" element={<DocumentVerificationPage />} />
          <Route path="applicants" element={<ApplicantsPage />} />
          <Route path="vulnerability" element={<VulnerabilityPage />} />
          <Route path="eligibility" element={<EligibilityPage />} />
          <Route path="budgets" element={<BudgetsPage />} />
          <Route path="classical" element={<ClassicalOptPage />} />
          <Route path="subsidies" element={<ApprovedSubsidiesPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="profile" element={<ProfileSettings />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <FloatingAssistant />
    </BrowserRouter>
  )
}

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </LanguageProvider>
  )
}

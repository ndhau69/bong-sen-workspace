import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { isSupabaseConfigured } from '@/lib/supabase'
import { SetupRequiredView } from '@/components/common/SetupRequiredView'
import { AuthProvider } from '@/features/auth/AuthContext'
import { LoginPage } from '@/features/auth/LoginPage'
import { ProtectedRoute } from '@/features/auth/ProtectedRoute'
import { AppShell } from '@/app/AppShell'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { CustomersPage } from '@/features/customers/CustomersPage'
import { CustomerDetailPage } from '@/features/customers/CustomerDetailPage'
import { TaxReportsPage } from '@/features/tax-reports/TaxReportsPage'
import { CksReconciliationPage } from '@/features/cks-reconciliation/CksReconciliationPage'
import { CasesPage } from '@/features/cases/CasesPage'
import { CaseDetailPage } from '@/features/cases/CaseDetailPage'
import { FinancePage } from '@/features/finance/FinancePage'
import { OtherServiceDebtPage } from '@/features/finance/OtherServiceDebtPage'
import { ToolsHubPage } from '@/features/tools/ToolsHubPage'
import { ViettelPostPage } from '@/features/tools/ViettelPostPage'
import { CompanyEnglishNamePage } from '@/features/tools/CompanyEnglishNamePage'
import { BusinessLineAdvisorPage } from '@/features/tools/BusinessLineAdvisorPage'
import { AqhContractPage } from '@/features/tools/AqhContractPage'
import { AddressConverterPage } from '@/features/tools/AddressConverterPage'
import { DocumentsPage } from '@/features/documents/DocumentsPage'
import { ReportsPage } from '@/features/reports/ReportsPage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { UserAccessPage } from '@/features/users/UserAccessPage'
import { PwaInstallPrompt } from '@/pwa/PwaInstallPrompt'
import { ThemeProvider, useTheme } from '@/features/theme/ThemeContext'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1
    }
  }
})

function AppToaster() {
  const { theme } = useTheme()
  return <Toaster position="top-right" richColors theme={theme} />
}

export default function App() {
  if (!isSupabaseConfigured) {
    return (
      <ThemeProvider>
        <SetupRequiredView />
      </ThemeProvider>
    )
  }

  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter basename={import.meta.env.BASE_URL}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              element={
                <ProtectedRoute>
                  <AppShell />
                </ProtectedRoute>
              }
            >
              <Route
                index
                element={
                  <ProtectedRoute screenKey="dashboard">
                    <DashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customers"
                element={
                  <ProtectedRoute screenKey="customers">
                    <CustomersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customers/:id"
                element={
                  <ProtectedRoute screenKey="customers">
                    <CustomerDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/tax-reports"
                element={
                  <ProtectedRoute screenKey="tax_reports">
                    <TaxReportsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/cks-reconciliation"
                element={
                  <ProtectedRoute screenKey="cks_reconciliation">
                    <CksReconciliationPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/cases"
                element={
                  <ProtectedRoute screenKey="cases">
                    <CasesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/cases/:id"
                element={
                  <ProtectedRoute screenKey="cases">
                    <CaseDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/finance"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'manager', 'accountant']} screenKey="finance">
                    <FinancePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/other-debt"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'manager', 'accountant']} screenKey="other_debt">
                    <OtherServiceDebtPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/tools"
                element={
                  <ProtectedRoute>
                    <ToolsHubPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/viettel-post"
                element={
                  <ProtectedRoute screenKey="viettel_post">
                    <ViettelPostPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/company-english-name"
                element={
                  <ProtectedRoute screenKey="company_english_name">
                    <CompanyEnglishNamePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/business-line-advisor"
                element={
                  <ProtectedRoute screenKey="business_line_advisor">
                    <BusinessLineAdvisorPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/aqh-contract"
                element={
                  <ProtectedRoute screenKey="aqh_contract">
                    <AqhContractPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/address-converter"
                element={
                  <ProtectedRoute screenKey="address_converter">
                    <AddressConverterPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/documents"
                element={
                  <ProtectedRoute screenKey="documents">
                    <DocumentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/reports"
                element={
                  <ProtectedRoute screenKey="reports">
                    <ReportsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/settings"
                element={
                  <ProtectedRoute screenKey="settings">
                    <SettingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/user-access"
                element={
                  <ProtectedRoute allowedRoles={['admin']} screenKey="user_access">
                    <UserAccessPage />
                  </ProtectedRoute>
                }
              />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </BrowserRouter>
          <PwaInstallPrompt />
          <AppToaster />
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  )
}

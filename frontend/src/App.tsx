import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { useEffect } from 'react'
import { PrivacyBanner } from './components/ui/PrivacyBanner'
import { Spinner } from './components/ui/Spinner'
import { useAuthStore } from './store/auth.store'
import * as authApi from './api/auth.api'

import LoginPage from './pages/Login'
import SuperAdminLoginPage from './pages/SuperAdmin/Login'
import SuperAdminDashboard from './pages/SuperAdmin/Dashboard'
import TenantsPage from './pages/SuperAdmin'
import PipelinePage from './pages/SuperAdmin/Pipeline'
import PipelineConfiguracaoPage from './pages/SuperAdmin/Pipeline/ConfiguracaoPage'
import DeliveryCalendarPage from './pages/SuperAdmin/Pipeline/DeliveryCalendar'
import ComercialDashboardPage from './pages/SuperAdmin/Pipeline/Dashboard'
import BriefingPage from './pages/SuperAdmin/Briefing'
import SuperAdminClientesPage from './pages/SuperAdmin/Clientes'
import SuperAdminClientesArquivadosPage from './pages/SuperAdmin/ClientesArquivados'
import ComercialConfiguracoesPage from './pages/SuperAdmin/ComercialConfiguracoes'
import ProspeccaoPage from './pages/SuperAdmin/Prospeccao'
import CampanhaPage from './pages/SuperAdmin/Campanha'
import TenantUsersPage from './pages/SuperAdmin/TenantUsers'
import FinanceiroPage from './pages/SuperAdmin/Financeiro'
import SegurancaPage from './pages/SuperAdmin/Seguranca'
import SuperAdminAuditoria from './pages/SuperAdmin/Auditoria'
import SuportePage from './pages/SuperAdmin/Suporte'
import SuporteDashboardPage from './pages/SuperAdmin/Suporte/Dashboard'
import SuporteKanbanPage from './pages/SuperAdmin/Suporte/Kanban'
import SuporteClientesPage from './pages/SuperAdmin/Suporte/Clientes'
import SuporteClientesArquivadosPage from './pages/SuperAdmin/Suporte/ClientesArquivados'
import SuporteConfiguracoesPage from './pages/SuperAdmin/Suporte/Configuracoes'
import AlertasPage from './pages/SuperAdmin/Alertas'
import SuperAdminEmailPage from './pages/SuperAdmin/Email'
import ContratosPage from './pages/SuperAdmin/Contratos'
import IntegracoesZapSignPage from './pages/SuperAdmin/Integracoes/ZapSign'
import IntegracoesAsaasPage from './pages/SuperAdmin/Integracoes/Asaas'
import IntegracoesWhatsAppCloudPage from './pages/SuperAdmin/Integracoes/WhatsAppCloud'
import GoogleCalendarPage from './pages/SuperAdmin/Integracoes/GoogleCalendar'
import IntegracoesConfiguracoesPage from './pages/SuperAdmin/Integracoes/Configuracoes'
import RelatoriosPage from './pages/SuperAdmin/Relatorios'
import PagamentosPage from './pages/SuperAdmin/Pagamentos'
import DashboardPage from './pages/Dashboard'
import CourtsPage from './pages/Courts'
import BookingsPage from './pages/Bookings'
import TournamentsPage from './pages/Tournaments'
import TournamentPage from './pages/Tournaments/TournamentPage'
import TournamentTVPage from './pages/Tournaments/TournamentTV'
import TournamentBracketPage from './pages/Tournaments/TournamentBracket'
import BarPage from './pages/Bar'
import ComandasPage from './pages/Comandas'
import FinancialPage from './pages/Financial'
import SettingsPage from './pages/Settings'
import MarketingPage from './pages/Marketing'
import ClientsPage from './pages/Clients'
import RentalsPage from './pages/Rentals'
import ReportsPage from './pages/Reports'
import AutoBookingPage from './pages/AutoBooking'
import AuditPage from './pages/Audit'
import SuporteUserPage from './pages/Suporte'
import AccountPage from './pages/Account'
import LandingPageEditorPage from './pages/LandingPageEditor'
import PublicLandingPage from './pages/PublicLanding'
import PublicBookingPage from './pages/PublicBooking'
import BriefingPublicPage from './pages/BriefingPublic'
import ConfirmPresencePage from './pages/ConfirmPresence'
import PrivacidadePage from './pages/Privacidade'
import TermosPage from './pages/Termos'

function RedirectToAgendamento() {
  const { slug } = useParams<{ slug: string }>()
  return <Navigate to={`/agendamento/${slug}`} replace />
}

/** Enquanto existe token salvo mas ainda não confirmamos quem é o usuário
 * (userLoaded=false — ver auth.store.ts), os guards de rota mostram isso em
 * vez de decidir redirecionamento com `user` ainda null. */
function AuthLoading() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <Spinner size="lg" className="text-orange-500" />
    </div>
  )
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user, userLoaded } = useAuthStore()
  if (!isAuthenticated) return <Navigate to="/login" replace />
  if (!userLoaded) return <AuthLoading />
  if (user?.role === 'SUPERADMIN') return <Navigate to="/superadmin" replace />
  return <>{children}</>
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user, userLoaded } = useAuthStore()
  if (!isAuthenticated) return <Navigate to="/login" replace />
  if (!userLoaded) return <AuthLoading />
  if (user?.role === 'SUPERADMIN') return <Navigate to="/superadmin" replace />
  if (user?.role !== 'ADMIN') return <Navigate to="/" replace />
  return <>{children}</>
}

function RequireSuperAdmin({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user, userLoaded } = useAuthStore()
  if (!isAuthenticated) return <Navigate to="/superadmin/login" replace />
  if (!userLoaded) return <AuthLoading />
  if (user?.role !== 'SUPERADMIN') return <Navigate to="/" replace />
  return <>{children}</>
}

function AppInit() {
  const accessToken = useAuthStore((s) => s.accessToken)

  useEffect(() => {
    if (!accessToken) return
    authApi.getMe()
      .then((u) => useAuthStore.getState().setUser(u))
      .catch((err) => {
        if (err?.response?.status === 401) {
          useAuthStore.getState().clearAuth()
        }
      })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken])

  return null
}

export default function App() {
  return (
    <BrowserRouter>
      <AppInit />
      <PrivacyBanner />
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3000,
          style: { fontSize: '14px', background: 'rgb(var(--surface))', color: 'rgb(var(--fg))', border: '1px solid rgb(var(--border))' },
        }}
      />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/superadmin/login" element={<SuperAdminLoginPage />} />
        <Route path="/superadmin" element={<RequireSuperAdmin><SuperAdminDashboard /></RequireSuperAdmin>} />
        <Route path="/superadmin/tenants" element={<RequireSuperAdmin><TenantsPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/pipeline" element={<RequireSuperAdmin><PipelinePage /></RequireSuperAdmin>} />
        <Route path="/superadmin/pipeline/calendario" element={<RequireSuperAdmin><DeliveryCalendarPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/pipeline/:id/configurar" element={<RequireSuperAdmin><PipelineConfiguracaoPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/comercial/dashboard" element={<RequireSuperAdmin><ComercialDashboardPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/briefing" element={<RequireSuperAdmin><BriefingPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/clientes" element={<RequireSuperAdmin><SuperAdminClientesPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/clientes-arquivados" element={<RequireSuperAdmin><SuperAdminClientesArquivadosPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/comercial/configuracoes" element={<RequireSuperAdmin><ComercialConfiguracoesPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/comercial/prospeccao" element={<RequireSuperAdmin><ProspeccaoPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/comercial/campanha" element={<RequireSuperAdmin><CampanhaPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/usuarios" element={<RequireSuperAdmin><TenantUsersPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/financeiro" element={<RequireSuperAdmin><FinanceiroPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/auditoria" element={<RequireSuperAdmin><SuperAdminAuditoria /></RequireSuperAdmin>} />
        <Route path="/superadmin/seguranca" element={<RequireSuperAdmin><SegurancaPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/email" element={<RequireSuperAdmin><SuperAdminEmailPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/contratos" element={<RequireSuperAdmin><ContratosPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/integracoes/zapsign" element={<RequireSuperAdmin><IntegracoesZapSignPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/integracoes/asaas" element={<RequireSuperAdmin><IntegracoesAsaasPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/integracoes/whatsapp-cloud" element={<RequireSuperAdmin><IntegracoesWhatsAppCloudPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/integracoes/google-calendar" element={<RequireSuperAdmin><GoogleCalendarPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/integracoes/configuracoes" element={<RequireSuperAdmin><IntegracoesConfiguracoesPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/relatorios" element={<RequireSuperAdmin><RelatoriosPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/pagamentos" element={<RequireSuperAdmin><PagamentosPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/suporte" element={<RequireSuperAdmin><SuportePage /></RequireSuperAdmin>} />
        <Route path="/superadmin/suporte/dashboard" element={<RequireSuperAdmin><SuporteDashboardPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/suporte/kanban" element={<RequireSuperAdmin><SuporteKanbanPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/suporte/clientes" element={<RequireSuperAdmin><SuporteClientesPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/suporte/clientes-arquivados" element={<RequireSuperAdmin><SuporteClientesArquivadosPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/suporte/configuracoes" element={<RequireSuperAdmin><SuporteConfiguracoesPage /></RequireSuperAdmin>} />
        <Route path="/superadmin/alertas" element={<RequireSuperAdmin><AlertasPage /></RequireSuperAdmin>} />
        <Route path="/" element={<RequireAuth><DashboardPage /></RequireAuth>} />
        <Route path="/courts" element={<RequireAuth><CourtsPage /></RequireAuth>} />
        <Route path="/bookings" element={<RequireAuth><BookingsPage /></RequireAuth>} />
        <Route path="/tournaments" element={<RequireAuth><TournamentsPage /></RequireAuth>} />
        <Route path="/tournaments/:id" element={<RequireAuth><TournamentPage /></RequireAuth>} />
        <Route path="/tournaments/:id/tv" element={<RequireAuth><TournamentTVPage /></RequireAuth>} />
        <Route path="/tournaments/:id/bracket" element={<RequireAuth><TournamentBracketPage /></RequireAuth>} />
        <Route path="/clients" element={<RequireAuth><ClientsPage /></RequireAuth>} />
        <Route path="/rentals" element={<RequireAuth><RentalsPage /></RequireAuth>} />
        {/* Admin-only routes */}
        <Route path="/bar" element={<RequireAdmin><BarPage /></RequireAdmin>} />
        <Route path="/comandas" element={<RequireAuth><ComandasPage /></RequireAuth>} />
        <Route path="/financial" element={<RequireAdmin><FinancialPage /></RequireAdmin>} />
        <Route path="/marketing" element={<RequireAdmin><MarketingPage /></RequireAdmin>} />
        <Route path="/settings" element={<RequireAdmin><SettingsPage /></RequireAdmin>} />
        <Route path="/landing-page" element={<RequireAdmin><LandingPageEditorPage /></RequireAdmin>} />
        <Route path="/reports" element={<RequireAdmin><ReportsPage /></RequireAdmin>} />
        <Route path="/auto-booking" element={<RequireAdmin><AutoBookingPage /></RequireAdmin>} />
        <Route path="/audit" element={<RequireAdmin><AuditPage /></RequireAdmin>} />
        <Route path="/suporte" element={<RequireAuth><SuporteUserPage /></RequireAuth>} />
        <Route path="/minha-conta" element={<RequireAuth><AccountPage /></RequireAuth>} />
        <Route path="/agendamento/:slug" element={<PublicBookingPage />} />
        <Route path="/booking/:slug" element={<RedirectToAgendamento />} />
        <Route path="/site/:slug" element={<PublicLandingPage />} />
        <Route path="/briefing/:token" element={<BriefingPublicPage />} />
        <Route path="/confirmar/:id" element={<ConfirmPresencePage />} />
        <Route path="/privacidade" element={<PrivacidadePage />} />
        <Route path="/termos" element={<TermosPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

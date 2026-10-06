import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { lazy, Suspense, useEffect } from 'react'
import { PrivacyBanner } from './components/ui/PrivacyBanner'
import { Spinner } from './components/ui/Spinner'
import { useAuthStore } from './store/auth.store'
import * as authApi from './api/auth.api'

import LoginPage from './pages/Login'
const SuperAdminLoginPage = lazyWithRetry(() => import('./pages/SuperAdmin/Login'))
const SuperAdminDashboard = lazyWithRetry(() => import('./pages/SuperAdmin/Dashboard'))
const TenantsPage = lazyWithRetry(() => import('./pages/SuperAdmin'))
const PipelinePage = lazyWithRetry(() => import('./pages/SuperAdmin/Pipeline'))
const PipelineConfiguracaoPage = lazyWithRetry(() => import('./pages/SuperAdmin/Pipeline/ConfiguracaoPage'))
const DeliveryCalendarPage = lazyWithRetry(() => import('./pages/SuperAdmin/Pipeline/DeliveryCalendar'))
const ComercialDashboardPage = lazyWithRetry(() => import('./pages/SuperAdmin/Pipeline/Dashboard'))
const BriefingPage = lazyWithRetry(() => import('./pages/SuperAdmin/Briefing'))
const SuperAdminClientesPage = lazyWithRetry(() => import('./pages/SuperAdmin/Clientes'))
const SuperAdminClientesArquivadosPage = lazyWithRetry(() => import('./pages/SuperAdmin/ClientesArquivados'))
const ComercialConfiguracoesPage = lazyWithRetry(() => import('./pages/SuperAdmin/ComercialConfiguracoes'))
const ProspeccaoPage = lazyWithRetry(() => import('./pages/SuperAdmin/Prospeccao'))
const CampanhaPage = lazyWithRetry(() => import('./pages/SuperAdmin/Campanha'))
const TenantUsersPage = lazyWithRetry(() => import('./pages/SuperAdmin/TenantUsers'))
const FinanceiroPage = lazyWithRetry(() => import('./pages/SuperAdmin/Financeiro'))
const SegurancaPage = lazyWithRetry(() => import('./pages/SuperAdmin/Seguranca'))
const SuperAdminAuditoria = lazyWithRetry(() => import('./pages/SuperAdmin/Auditoria'))
const SuportePage = lazyWithRetry(() => import('./pages/SuperAdmin/Suporte'))
const SuporteDashboardPage = lazyWithRetry(() => import('./pages/SuperAdmin/Suporte/Dashboard'))
const SuporteKanbanPage = lazyWithRetry(() => import('./pages/SuperAdmin/Suporte/Kanban'))
const SuporteClientesPage = lazyWithRetry(() => import('./pages/SuperAdmin/Suporte/Clientes'))
const SuporteClientesArquivadosPage = lazyWithRetry(() => import('./pages/SuperAdmin/Suporte/ClientesArquivados'))
const SuporteConfiguracoesPage = lazyWithRetry(() => import('./pages/SuperAdmin/Suporte/Configuracoes'))
const AlertasPage = lazyWithRetry(() => import('./pages/SuperAdmin/Alertas'))
const SuperAdminEmailPage = lazyWithRetry(() => import('./pages/SuperAdmin/Email'))
const ContratosPage = lazyWithRetry(() => import('./pages/SuperAdmin/Contratos'))
const IntegracoesZapSignPage = lazyWithRetry(() => import('./pages/SuperAdmin/Integracoes/ZapSign'))
const IntegracoesAsaasPage = lazyWithRetry(() => import('./pages/SuperAdmin/Integracoes/Asaas'))
const IntegracoesWhatsAppCloudPage = lazyWithRetry(() => import('./pages/SuperAdmin/Integracoes/WhatsAppCloud'))
const GoogleCalendarPage = lazyWithRetry(() => import('./pages/SuperAdmin/Integracoes/GoogleCalendar'))
const IntegracoesConfiguracoesPage = lazyWithRetry(() => import('./pages/SuperAdmin/Integracoes/Configuracoes'))
const RelatoriosPage = lazyWithRetry(() => import('./pages/SuperAdmin/Relatorios'))
const PagamentosPage = lazyWithRetry(() => import('./pages/SuperAdmin/Pagamentos'))
const DashboardPage = lazyWithRetry(() => import('./pages/Dashboard'))
const CourtsPage = lazyWithRetry(() => import('./pages/Courts'))
const BookingsPage = lazyWithRetry(() => import('./pages/Bookings'))
const TournamentsPage = lazyWithRetry(() => import('./pages/Tournaments'))
const TournamentPage = lazyWithRetry(() => import('./pages/Tournaments/TournamentPage'))
const TournamentTVPage = lazyWithRetry(() => import('./pages/Tournaments/TournamentTV'))
const TournamentBracketPage = lazyWithRetry(() => import('./pages/Tournaments/TournamentBracket'))
const BarPage = lazyWithRetry(() => import('./pages/Bar'))
const ComandasPage = lazyWithRetry(() => import('./pages/Comandas'))
const FinancialPage = lazyWithRetry(() => import('./pages/Financial'))
const SettingsPage = lazyWithRetry(() => import('./pages/Settings'))
const MarketingPage = lazyWithRetry(() => import('./pages/Marketing'))
const ClientsPage = lazyWithRetry(() => import('./pages/Clients'))
const RentalsPage = lazyWithRetry(() => import('./pages/Rentals'))
const ReportsPage = lazyWithRetry(() => import('./pages/Reports'))
const AutoBookingPage = lazyWithRetry(() => import('./pages/AutoBooking'))
const AuditPage = lazyWithRetry(() => import('./pages/Audit'))
const SuporteUserPage = lazyWithRetry(() => import('./pages/Suporte'))
const AccountPage = lazyWithRetry(() => import('./pages/Account'))
const LandingPageEditorPage = lazyWithRetry(() => import('./pages/LandingPageEditor'))
const PublicLandingPage = lazyWithRetry(() => import('./pages/PublicLanding'))
const PublicBookingPage = lazyWithRetry(() => import('./pages/PublicBooking'))
const BriefingPublicPage = lazyWithRetry(() => import('./pages/BriefingPublic'))
const ConfirmPresencePage = lazyWithRetry(() => import('./pages/ConfirmPresence'))
const PrivacidadePage = lazyWithRetry(() => import('./pages/Privacidade'))
const TermosPage = lazyWithRetry(() => import('./pages/Termos'))
/**
 * `lazy` com uma segunda chance: depois de um deploy novo, os arquivos de
 * versões antigas deixam de existir no servidor e quem estava com a aba aberta
 * recebe erro ao navegar. Na primeira falha recarregamos a página uma única
 * vez (o sessionStorage evita laço de recarga) para pegar a versão atual.
 */
function lazyWithRetry<T extends React.ComponentType<any>>(factory: () => Promise<{ default: T }>) { // eslint-disable-line @typescript-eslint/no-explicit-any
  return lazy(async () => {
    const key = 'chunk-reload'
    try {
      const mod = await factory()
      sessionStorage.removeItem(key)
      return mod
    } catch (err) {
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, '1')
        window.location.reload()
        return new Promise<{ default: T }>(() => {}) // aguarda o reload
      }
      throw err
    }
  })
}

function RedirectToAgendamento() {
  const { slug } = useParams<{ slug: string }>()
  return <Navigate to={`/agendamento/${slug}`} replace />
}

/** Enquanto existe token salvo mas ainda não confirmamos quem é o usuário
 * (userLoaded=false — ver auth.store.ts), os guards de rota mostram isso em
 * vez de decidir redirecionamento com `user` ainda null. */
function AuthLoading() {
  return (
    <div className="min-h-dvh flex items-center justify-center">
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
      <Suspense fallback={<AuthLoading />}>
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
      </Suspense>
    </BrowserRouter>
  )
}

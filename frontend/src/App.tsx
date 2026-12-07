import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { Suspense, useEffect } from 'react'
import { PrivacyBanner } from './components/ui/PrivacyBanner'
import { Spinner } from './components/ui/Spinner'
import { useAuthStore } from './store/auth.store'
import * as authApi from './api/auth.api'
import { refreshSession } from './api/axios'
import { lazyPage } from './utils/lazyPage'
import { ErrorBoundary } from './components/ui/ErrorBoundary'

// Cada tela vira um arquivo JavaScript próprio, baixado só quando é aberta. Antes o app inteiro
// (1,57 MB) era baixado de uma vez, inclusive por quem só abre o link público de reserva.
const LoginPage = lazyPage(() => import('./pages/Login'))
const DashboardPage = lazyPage(() => import('./pages/Dashboard'))
const CourtsPage = lazyPage(() => import('./pages/Courts'))
const BookingsPage = lazyPage(() => import('./pages/Bookings'))
const TournamentsPage = lazyPage(() => import('./pages/Tournaments'))
const TournamentPage = lazyPage(() => import('./pages/Tournaments/TournamentPage'))
const TournamentTVPage = lazyPage(() => import('./pages/Tournaments/TournamentTV'))
const TournamentBracketPage = lazyPage(() => import('./pages/Tournaments/TournamentBracket'))
const BarPage = lazyPage(() => import('./pages/Bar'))
const ComandasPage = lazyPage(() => import('./pages/Comandas'))
const FinancialPage = lazyPage(() => import('./pages/Financial'))
const SettingsPage = lazyPage(() => import('./pages/Settings'))
const MarketingPage = lazyPage(() => import('./pages/Marketing'))
const ClientsPage = lazyPage(() => import('./pages/Clients'))
const RentalsPage = lazyPage(() => import('./pages/Rentals'))
const ReportsPage = lazyPage(() => import('./pages/Reports'))
const AutoBookingPage = lazyPage(() => import('./pages/AutoBooking'))
const AuditPage = lazyPage(() => import('./pages/Audit'))
const SuporteUserPage = lazyPage(() => import('./pages/Suporte'))
const AccountPage = lazyPage(() => import('./pages/Account'))
const LandingPageEditorPage = lazyPage(() => import('./pages/LandingPageEditor'))
const PublicLandingPage = lazyPage(() => import('./pages/PublicLanding'))
const PublicBookingPage = lazyPage(() => import('./pages/PublicBooking'))
const ConfirmPresencePage = lazyPage(() => import('./pages/ConfirmPresence'))
const PublicTournamentPage = lazyPage(() => import('./pages/PublicTournament'))
const PrivacidadePage = lazyPage(() => import('./pages/Privacidade'))
const TermosPage = lazyPage(() => import('./pages/Termos'))


function PageLoading() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <Spinner size="lg" className="text-primary-500" />
    </div>
  )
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
    <div className="min-h-screen flex items-center justify-center">
      <Spinner size="lg" className="text-primary-500" />
    </div>
  )
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, userLoaded } = useAuthStore()
  if (!isAuthenticated) return <Navigate to="/login" replace />
  if (!userLoaded) return <AuthLoading />
  return <>{children}</>
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user, userLoaded } = useAuthStore()
  if (!isAuthenticated) return <Navigate to="/login" replace />
  if (!userLoaded) return <AuthLoading />
  if (user?.role !== 'ADMIN') return <Navigate to="/" replace />
  return <>{children}</>
}

function AppInit() {
  const accessToken = useAuthStore((s) => s.accessToken)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)

  // Ao abrir o app com uma sessão salva, pega um access token novo pelo cookie httpOnly. Sem sessão
  // válida (cookie vencido ou apagado), volta para o estado de deslogado e as rotas mandam ao login.
  useEffect(() => {
    if (!isAuthenticated || accessToken) return
    refreshSession().catch(() => useAuthStore.getState().clearAuth())
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated])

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

  // Módulos liberados pelo super admin (e o resto do perfil) chegam em /auth/me, que só rodava ao abrir o app —
  // quem já estava logado só via a mudança depois de recarregar. Reconsulta ao voltar para a aba e a cada minuto.
  useEffect(() => {
    if (!accessToken) return
    const refresh = () => {
      if (document.visibilityState !== 'visible') return
      authApi.getMe().then((u) => useAuthStore.getState().setUser(u)).catch(() => { /* sem rede: mantém o que já tem */ })
    }
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    const timer = window.setInterval(refresh, 60_000)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
      window.clearInterval(timer)
    }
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
      <ErrorBoundary>
      <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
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
        <Route path="/confirmar/:id" element={<ConfirmPresencePage />} />
        <Route path="/torneio/:slug/:id" element={<PublicTournamentPage />} />
        <Route path="/privacidade" element={<PrivacidadePage />} />
        <Route path="/termos" element={<TermosPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
      </ErrorBoundary>
    </BrowserRouter>
  )
}

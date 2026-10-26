import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { useEffect } from 'react'
import { PrivacyBanner } from './components/ui/PrivacyBanner'
import { Spinner } from './components/ui/Spinner'
import { useAuthStore } from './store/auth.store'
import * as authApi from './api/auth.api'

import LoginPage from './pages/Login'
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
import ConfirmPresencePage from './pages/ConfirmPresence'
import PublicTournamentPage from './pages/PublicTournament'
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
    </BrowserRouter>
  )
}

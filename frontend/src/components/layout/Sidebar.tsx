import { useLayoutEffect, useRef } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  MapPin,
  CalendarDays,
  Trophy,
  Settings,
  DollarSign,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Beer,
  ClipboardList,
  Users,
  CalendarRange,
  BarChart2,
  Link,
  ScrollText,
  Moon,
  Sun,
  LifeBuoy,
  Megaphone,
  Globe,
  X,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '../../utils/cn'
import { useAuthStore } from '../../store/auth.store'
import { useUIStore } from '../../store/ui.store'
import * as authApi from '../../api/auth.api'
import toast from 'react-hot-toast'

interface NavItem { to: string; icon: LucideIcon; label: string; module?: string; end?: boolean }

const commonItems: NavItem[] = [
  { to: '/courts',      icon: MapPin,          label: 'Quadras',         module: 'courts' },
  { to: '/bookings',    icon: CalendarDays,    label: 'Agendamentos',    module: 'bookings' },
  { to: '/tournaments', icon: Trophy,          label: 'Torneios',        module: 'tournaments' },
  { to: '/clients',     icon: Users,           label: 'Clientes',        module: 'clients' },
  { to: '/rentals',     icon: CalendarRange,   label: 'Mensalistas',     module: 'rentals' },
  { to: '/comandas',    icon: ClipboardList,   label: 'Comandas',        module: 'comandas' },
]

const adminItems: NavItem[] = [
  { to: '/bar',          icon: Beer,           label: 'Bar',             module: 'bar' },
  { to: '/financial',    icon: DollarSign,     label: 'Financeiro',      module: 'financial' },
  { to: '/reports',      icon: BarChart2,      label: 'Relatórios',      module: 'reports' },
  { to: '/marketing',    icon: Megaphone,      label: 'Marketing',       module: 'marketing' },
  { to: '/landing-page', icon: Globe,          label: 'Landing Page',    module: 'landingpage' },
  { to: '/auto-booking', icon: Link,           label: 'Agendamento Auto.', module: 'auto_booking' },
  { to: '/audit',        icon: ScrollText,     label: 'Auditoria',       module: 'audit' },
  { to: '/settings',     icon: Settings,       label: 'Configurações',   module: 'settings' },
]

// Cada página monta seu próprio <Layout> (e portanto sua própria <Sidebar>)
// em vez de um layout persistente com <Outlet> — então a sidebar inteira
// remonta a cada troca de rota. Guardamos fora do componente:
// - o scroll do menu (senão ele voltava pro topo a cada clique);
// - a posição do destaque do item ativo, pra ele DESLIZAR do item anterior
//   até o novo em vez de simplesmente aparecer.
let savedNavScrollTop = 0
let savedIndicator: { top: number; height: number } | null = null

const isDesktop = () => window.matchMedia('(min-width: 1024px)').matches

export function Sidebar() {
  const { user, refreshToken, clearAuth, hasModule } = useAuthStore()
  const { sidebarOpen, toggleSidebar, setSidebarOpen, darkMode, toggleDarkMode } = useUIStore()
  const navigate = useNavigate()
  const navRef = useRef<HTMLElement>(null)
  const indicatorRef = useRef<HTMLSpanElement>(null)

  // Restaura o scroll salvo antes do navegador pintar o novo menu — evita o
  // "pulo" visível pro topo seguido de um salto de volta pra posição certa.
  useLayoutEffect(() => {
    if (navRef.current) navRef.current.scrollTop = savedNavScrollTop
  }, [])

  // Destaque deslizante do item ativo.
  useLayoutEffect(() => {
    const nav = navRef.current
    const ind = indicatorRef.current
    if (!nav || !ind) return
    const active = nav.querySelector<HTMLElement>('a[aria-current="page"]')
    if (!active) { ind.style.opacity = '0'; return }
    const target = { top: active.offsetTop, height: active.offsetHeight }
    const from = savedIndicator ?? target
    ind.style.transition = 'none'
    ind.style.opacity = '1'
    ind.style.transform = `translateY(${from.top}px)`
    ind.style.height = `${from.height}px`
    // Força o navegador a aplicar a posição antiga antes de animar pra nova.
    void ind.offsetHeight
    ind.style.transition = ''
    ind.style.transform = `translateY(${target.top}px)`
    ind.style.height = `${target.height}px`
    savedIndicator = target
  }, [sidebarOpen])

  const isAdmin = user?.role === 'ADMIN'
  const visibleCommon = commonItems.filter((item) => !item.module || hasModule(item.module))
  const visibleAdmin  = isAdmin ? adminItems.filter((item) => !item.module || hasModule(item.module)) : []

  async function handleLogout() {
    try {
      if (refreshToken) await authApi.logout(refreshToken)
    } catch {
      // ignore
    }
    clearAuth()
    navigate('/login')
    toast.success('Sessão encerrada')
  }

  // No celular o menu é uma gaveta: fecha sozinho depois de escolher a tela.
  function handleNavigate() {
    if (!isDesktop()) setSidebarOpen(false)
  }

  function renderItem({ to, icon: Icon, label, end }: NavItem) {
    return (
      <NavLink
        key={to}
        to={to}
        end={end}
        onClick={handleNavigate}
        title={!sidebarOpen ? label : undefined}
        className={({ isActive }) =>
          cn(
            'group relative z-10 flex items-center gap-3 h-10 px-3 mx-3 rounded-lg text-[13.5px] font-semibold italic transition-colors duration-200',
            isActive ? 'text-white' : 'text-white/60 hover:text-white hover:bg-white/[0.06]',
            !sidebarOpen && 'lg:justify-center lg:px-0',
          )
        }
      >
        {({ isActive }) => (
          <>
            <Icon
              size={18}
              strokeWidth={isActive ? 2.25 : 1.9}
              className={cn('shrink-0 transition-transform duration-300 ease-spring', !isActive && 'group-hover:scale-110')}
            />
            <span className={cn('truncate', !sidebarOpen && 'lg:hidden')}>{label}</span>
          </>
        )}
      </NavLink>
    )
  }

  const initials = user?.name.split(' ').filter(Boolean).map((p) => p[0]).slice(0, 2).join('').toUpperCase()

  return (
    <>
      {/* Fundo escuro atrás da gaveta (só celular/tablet) */}
      <div
        className={cn(
          'fixed inset-0 z-20 bg-black/40 backdrop-blur-[2px] transition-opacity duration-300 lg:hidden',
          sidebarOpen ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
        onClick={() => setSidebarOpen(false)}
        aria-hidden
      />

      <aside
        className={cn(
          'fixed top-0 left-0 z-30 flex h-[100dvh] flex-col overflow-hidden bg-[#0F1013] text-white',
          'transition-[width,transform] duration-300 ease-out',
          sidebarOpen ? 'w-64 translate-x-0' : 'w-64 -translate-x-full lg:w-[72px] lg:translate-x-0',
        )}
        aria-label="Menu principal"
      >
        {/* Marcação de quadra ao fundo — a "assinatura" visual do ArenaHub */}
        <CourtMarkings />

        {/* Marca */}
        <div className={cn('relative flex h-16 shrink-0 items-center gap-3 px-4', !sidebarOpen && 'lg:justify-center lg:px-0')}>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white shadow-[0_6px_18px_-6px_rgba(184,0,0,0.6)]">
            <span className="text-[15px] font-black italic leading-none tracking-tighter text-[#B80000]">MK</span>
          </span>
          <div className={cn('min-w-0 leading-tight', !sidebarOpen && 'lg:hidden')}>
            <p className="text-[15px] font-extrabold italic tracking-tight">ArenaHub</p>
            <p className="text-[11px] text-white/45">por Grupo MK</p>
          </div>
          <button
            onClick={toggleSidebar}
            className={cn(
              'ml-auto rounded-lg p-1.5 text-white/50 transition-colors hover:bg-white/10 hover:text-white',
              !sidebarOpen && 'lg:hidden',
            )}
            aria-label="Recolher menu"
            title="Recolher menu"
          >
            <PanelLeftClose size={18} className="hidden lg:block" />
            <X size={18} className="lg:hidden" />
          </button>
        </div>

        {!sidebarOpen && (
          <button
            onClick={toggleSidebar}
            className="relative mx-auto mb-1 hidden rounded-lg p-2 text-white/50 transition-colors hover:bg-white/10 hover:text-white lg:block"
            aria-label="Expandir menu"
            title="Expandir menu"
          >
            <PanelLeftOpen size={18} />
          </button>
        )}

        <nav
          ref={navRef}
          onScroll={(e) => { savedNavScrollTop = e.currentTarget.scrollTop }}
          className="relative flex flex-1 flex-col gap-0.5 overflow-y-auto py-3 [&::-webkit-scrollbar]:hidden"
          style={{ scrollbarWidth: 'none' }}
        >
          {/* Destaque do item ativo (desliza entre os itens) */}
          <span
            ref={indicatorRef}
            aria-hidden
            className="pointer-events-none absolute left-3 right-3 top-0 z-0 rounded-lg bg-[#B80000] opacity-0 shadow-[0_8px_22px_-8px_rgba(184,0,0,0.85)] transition-[transform,height] duration-[420ms] ease-out"
          >
            <span className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-white/80" />
          </span>

          {renderItem({ to: '/', icon: LayoutDashboard, label: 'Dashboard', end: true })}

          <SectionLabel open={sidebarOpen}>Operação</SectionLabel>
          {visibleCommon.map(renderItem)}

          {visibleAdmin.length > 0 && (
            <>
              <SectionLabel open={sidebarOpen}>Administração</SectionLabel>
              {visibleAdmin.map(renderItem)}
            </>
          )}

          <SectionLabel open={sidebarOpen}>Ajuda</SectionLabel>
          {renderItem({ to: '/suporte', icon: LifeBuoy, label: 'Suporte' })}
        </nav>

        {/* Rodapé: conta, tema e sair */}
        <div className="relative shrink-0 border-t border-white/[0.07] p-3">
          {user && (
            <NavLink
              to="/minha-conta"
              onClick={handleNavigate}
              className={cn(
                'mb-1 flex items-center gap-3 rounded-lg p-2 transition-colors hover:bg-white/[0.06]',
                !sidebarOpen && 'lg:justify-center',
              )}
              title="Minha conta"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#B80000] to-[#5C0000] text-xs font-extrabold italic ring-2 ring-white/10">
                {initials}
              </span>
              <span className={cn('min-w-0', !sidebarOpen && 'lg:hidden')}>
                <span className="block truncate text-sm font-semibold">{user.name}</span>
                <span className="block truncate text-xs text-white/45">
                  {user.role === 'ADMIN' ? 'Administrador' : 'Operador'} · {user.email}
                </span>
              </span>
            </NavLink>
          )}
          <div className={cn('flex gap-1', !sidebarOpen && 'lg:flex-col')}>
            <button
              onClick={toggleDarkMode}
              title={darkMode ? 'Usar tema claro' : 'Usar tema escuro'}
              className="btn-press flex flex-1 items-center justify-center gap-2 rounded-lg px-2 py-2 text-[13px] font-semibold italic text-white/60 transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              {darkMode ? <Sun size={17} className="shrink-0 text-amber-300" /> : <Moon size={17} className="shrink-0" />}
              <span className={cn(!sidebarOpen && 'lg:hidden')}>{darkMode ? 'Claro' : 'Escuro'}</span>
            </button>
            <button
              onClick={handleLogout}
              title="Sair"
              className="btn-press flex flex-1 items-center justify-center gap-2 rounded-lg px-2 py-2 text-[13px] font-semibold italic text-white/60 transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              <LogOut size={17} className="shrink-0" />
              <span className={cn(!sidebarOpen && 'lg:hidden')}>Sair</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}

function SectionLabel({ open, children }: { open: boolean; children: string }) {
  return open ? (
    <p className="mx-6 mb-1 mt-4 text-[11px] font-semibold italic text-white/35">{children}</p>
  ) : (
    <div className="mx-auto my-3 hidden h-px w-6 bg-white/10 lg:block" aria-hidden />
  )
}

// Desenho de meia quadra (linhas de piso) bem apagado no fundo do menu.
function CourtMarkings() {
  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute -bottom-10 -right-24 h-[420px] w-[300px] text-white opacity-[0.045]"
      viewBox="0 0 300 420"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
    >
      <rect x="10" y="10" width="280" height="400" rx="2" />
      <line x1="10" y1="210" x2="290" y2="210" strokeWidth="5" />
      <line x1="40" y1="10" x2="40" y2="410" />
      <line x1="260" y1="10" x2="260" y2="410" />
      <line x1="40" y1="120" x2="260" y2="120" />
      <line x1="40" y1="300" x2="260" y2="300" />
      <line x1="150" y1="120" x2="150" y2="300" />
    </svg>
  )
}

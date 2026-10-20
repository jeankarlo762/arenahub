import { useLayoutEffect, useRef } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { isLgViewport } from '../../utils/breakpoints'
import {
  LayoutDashboard,
  MapPin,
  CalendarDays,
  Trophy,
  Settings,
  DollarSign,
  LogOut,
  Menu,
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
} from 'lucide-react'
import { cn } from '../../utils/cn'
import { useAuthStore } from '../../store/auth.store'
import { useUIStore } from '../../store/ui.store'
import { MTLogo } from '../ui/MTLogo'
import { ArenaSwitcher } from './ArenaSwitcher'
import * as authApi from '../../api/auth.api'
import toast from 'react-hot-toast'

type NavItem = { to: string; icon: typeof MapPin; label: string; module: string; adminOnly?: boolean }

// Grupos do Redesign A. Rotas e módulos são os mesmos de antes; só a organização e os nomes mudaram.
const groups: { title: string; items: NavItem[] }[] = [
  {
    title: 'Operação',
    items: [
      { to: '/bookings',  icon: CalendarDays,  label: 'Agendamentos', module: 'bookings' },
      { to: '/comandas',  icon: ClipboardList, label: 'Comandas',     module: 'comandas' },
      { to: '/bar',       icon: Beer,          label: 'Bar',          module: 'bar', adminOnly: true },
    ],
  },
  {
    title: 'Pessoas',
    items: [
      { to: '/clients', icon: Users,         label: 'Clientes',    module: 'clients' },
      { to: '/rentals', icon: CalendarRange, label: 'Mensalistas', module: 'rentals' },
    ],
  },
  {
    title: 'Arena',
    items: [
      { to: '/courts',      icon: MapPin, label: 'Quadras',  module: 'courts' },
      { to: '/tournaments', icon: Trophy, label: 'Torneios', module: 'tournaments' },
    ],
  },
  {
    title: 'Crescimento',
    items: [
      { to: '/marketing',    icon: Megaphone, label: 'Marketing',        module: 'marketing', adminOnly: true },
      { to: '/landing-page', icon: Globe,     label: 'Site da arena',    module: 'landingpage', adminOnly: true },
      { to: '/auto-booking', icon: Link,      label: 'Link de reserva',  module: 'auto_booking', adminOnly: true },
    ],
  },
  {
    title: 'Gestão',
    items: [
      { to: '/financial', icon: DollarSign, label: 'Financeiro',    module: 'financial', adminOnly: true },
      { to: '/reports',   icon: BarChart2,  label: 'Relatórios',    module: 'reports', adminOnly: true },
      { to: '/audit',     icon: ScrollText, label: 'Auditoria',     module: 'audit', adminOnly: true },
      { to: '/settings',  icon: Settings,   label: 'Configurações', module: 'settings', adminOnly: true },
    ],
  },
]

// Cada página monta seu próprio <Layout> (e portanto sua própria <Sidebar>)
// em vez de um layout persistente com <Outlet> — então a sidebar inteira
// remonta a cada troca de rota. Sem isso, o scroll do menu voltava pro topo
// toda vez que o usuário clicava num item mais abaixo na lista.
let savedNavScrollTop = 0

const navClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex items-center gap-3 px-4 py-2.5 mx-2 rounded-lg text-sm font-semibold italic transition-colors',
    isActive ? 'bg-primary-500 text-white' : 'text-rail-fg hover:bg-rail-2 hover:text-white',
  )

export function Sidebar() {
  const { user, refreshToken, clearAuth, hasModule } = useAuthStore()
  const { sidebarOpen, toggleSidebar, setSidebarOpen, darkMode, toggleDarkMode } = useUIStore()
  const navigate = useNavigate()
  const navRef = useRef<HTMLElement>(null)

  // Restaura o scroll salvo antes do navegador pintar o novo menu — evita o
  // "pulo" visível pro topo seguido de um salto de volta pra posição certa.
  useLayoutEffect(() => {
    if (navRef.current) navRef.current.scrollTop = savedNavScrollTop
  }, [])

  const isAdmin = user?.role === 'ADMIN'

  const visibleGroups = groups
    .map((g) => ({ ...g, items: g.items.filter((i) => hasModule(i.module) && (!i.adminOnly || isAdmin)) }))
    .filter((g) => g.items.length > 0)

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

  return (
    <>
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/30 z-20 lg:hidden"
          onClick={toggleSidebar}
        />
      )}

      <aside
        // No celular a sidebar é um drawer: ao tocar num link, fecha (senão continua cobrindo a tela da nova rota).
        onClick={(e) => {
          if (!isLgViewport() && (e.target as HTMLElement).closest('a')) setSidebarOpen(false)
        }}
        className={cn(
          'fixed top-0 left-0 h-screen h-dvh z-30 flex flex-col bg-rail text-white transition-all duration-200 overflow-hidden',
          sidebarOpen ? 'w-[248px]' : 'w-0 overflow-hidden lg:w-16',
        )}
      >
        <div className="flex items-center gap-3 px-4 h-20 border-b border-rail-2 shrink-0">
          <button
            onClick={toggleSidebar}
            className="p-1 rounded-lg hover:bg-rail-2 transition-colors lg:flex hidden shrink-0"
          >
            <Menu size={20} />
          </button>
          {sidebarOpen && <MTLogo size="lg" />}
        </div>

        <ArenaSwitcher collapsed={!sidebarOpen} />

        <nav
          ref={navRef}
          onScroll={(e) => { savedNavScrollTop = e.currentTarget.scrollTop }}
          className="flex-1 py-4 flex flex-col gap-0.5 overflow-y-auto [&::-webkit-scrollbar]:hidden"
          style={{ scrollbarWidth: 'none' }}
        >
          <NavLink to="/" end className={navClass}>
            <LayoutDashboard size={18} className="shrink-0" />
            {sidebarOpen && <span>Dashboard</span>}
          </NavLink>

          {visibleGroups.map((group) => (
            <div key={group.title} className="flex flex-col gap-0.5">
              {sidebarOpen ? (
                <p className="px-6 pt-4 pb-1 text-[10.5px] font-semibold italic uppercase tracking-wider text-rail-muted">
                  {group.title}
                </p>
              ) : (
                <div className="my-2 mx-4 border-t border-rail-2" />
              )}
              {group.items.map(({ to, icon: Icon, label }) => (
                <NavLink key={to} to={to} className={navClass} title={sidebarOpen ? undefined : label}>
                  <Icon size={18} className="shrink-0" />
                  {sidebarOpen && <span>{label}</span>}
                </NavLink>
              ))}
            </div>
          ))}

          <div className="my-3 mx-4 border-t border-rail-2" />
          <NavLink to="/suporte" className={navClass}>
            <LifeBuoy size={18} className="shrink-0" />
            {sidebarOpen && <span>Suporte</span>}
          </NavLink>
        </nav>

        <div className="border-t border-rail-2 p-4 shrink-0">
          {sidebarOpen && user && (
            <NavLink
              to="/minha-conta"
              className="flex items-center gap-3 mb-3 -mx-2 px-2 py-2 rounded-lg hover:bg-rail-2 transition-colors group"
              title="Minha conta"
            >
              <div className="w-8 h-8 rounded-full bg-primary-500/20 flex items-center justify-center shrink-0">
                <span className="text-xs font-bold text-orange-400">
                  {user.name.split(' ').map((p) => p[0]).slice(0, 2).join('')}
                </span>
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-white truncate">{user.name}</p>
                <p className="text-xs text-rail-muted truncate">{user.email}</p>
                <p className="text-xs text-rail-muted capitalize">{user.role === 'ADMIN' ? 'Administrador' : 'Operador'}</p>
              </div>
            </NavLink>
          )}
          <button
            onClick={toggleDarkMode}
            title={darkMode ? 'Desativar modo escuro' : 'Ativar modo escuro'}
            className="flex items-center gap-3 w-full px-2 py-2 rounded-lg text-sm text-rail-fg hover:bg-rail-2 hover:text-white transition-colors mb-1"
          >
            {darkMode
              ? <Sun size={18} className="shrink-0 text-yellow-400" />
              : <Moon size={18} className="shrink-0" />
            }
            {sidebarOpen && (
              <span>{darkMode ? 'Modo claro' : 'Modo escuro'}</span>
            )}
          </button>
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 w-full px-2 py-2 rounded-lg text-sm text-rail-fg hover:bg-rail-2 hover:text-white transition-colors"
          >
            <LogOut size={18} className="shrink-0" />
            {sidebarOpen && <span>Sair</span>}
          </button>
        </div>
      </aside>
    </>
  )
}

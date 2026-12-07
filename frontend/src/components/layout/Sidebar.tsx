import { useLayoutEffect, useRef, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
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
  ChevronRight,
} from 'lucide-react'
import { cn } from '../../utils/cn'
import { useAuthStore } from '../../store/auth.store'
import { useUIStore } from '../../store/ui.store'
import { MTLogo } from '../ui/MTLogo'
import { ArenaSwitcher } from './ArenaSwitcher'
import * as authApi from '../../api/auth.api'
import toast from 'react-hot-toast'

type NavItem = { to: string; icon: typeof MapPin; label: string; module: string; adminOnly?: boolean; end?: boolean }

// Menu em grupos que abrem e fecham. Rotas e módulos são os mesmos de antes; `bar` é a cor da faixa do
// cabeçalho de cada grupo (só para reconhecer o grupo de relance).
const groups: { title: string; bar: string; items: NavItem[] }[] = [
  {
    title: 'Home',
    bar: 'bg-tone-blue-solid',
    items: [
      { to: '/', icon: LayoutDashboard, label: 'Dashboard', module: '', end: true },
    ],
  },
  {
    title: 'Operação',
    bar: 'bg-primary-500',
    items: [
      { to: '/bookings',  icon: CalendarDays,  label: 'Agendamentos', module: 'bookings' },
      { to: '/comandas',  icon: ClipboardList, label: 'Comandas',     module: 'comandas' },
      { to: '/bar',       icon: Beer,          label: 'Bar',          module: 'bar', adminOnly: true },
    ],
  },
  {
    title: 'Clientes',
    bar: 'bg-tone-sky-solid',
    items: [
      { to: '/clients', icon: Users,         label: 'Clientes',    module: 'clients' },
      { to: '/rentals', icon: CalendarRange, label: 'Mensalistas', module: 'rentals' },
    ],
  },
  {
    title: 'Quadras',
    bar: 'bg-tone-green-solid',
    items: [
      { to: '/courts',      icon: MapPin, label: 'Quadras',  module: 'courts' },
      { to: '/tournaments', icon: Trophy, label: 'Torneios', module: 'tournaments' },
    ],
  },
  {
    title: 'Marketing',
    bar: 'bg-tone-amber-solid',
    items: [
      { to: '/marketing',    icon: Megaphone, label: 'Marketing',        module: 'marketing', adminOnly: true },
      { to: '/landing-page', icon: Globe,     label: 'Site da arena',    module: 'landingpage', adminOnly: true },
      { to: '/auto-booking', icon: Link,      label: 'Link de reserva',  module: 'auto_booking', adminOnly: true },
    ],
  },
  {
    title: 'Gestão',
    bar: 'bg-tone-purple-solid',
    items: [
      { to: '/financial', icon: DollarSign, label: 'Financeiro',    module: 'financial', adminOnly: true },
      { to: '/reports',   icon: BarChart2,  label: 'Relatórios',    module: 'reports', adminOnly: true },
      { to: '/audit',     icon: ScrollText, label: 'Auditoria',     module: 'audit', adminOnly: true },
    ],
  },
  {
    title: 'Configurações',
    bar: 'bg-tone-gray-solid',
    items: [
      { to: '/settings',  icon: Settings,   label: 'Configurações', module: 'settings', adminOnly: true },
    ],
  },
  {
    title: 'Suporte',
    bar: 'bg-tone-slate-solid',
    items: [
      { to: '/suporte', icon: LifeBuoy, label: 'Suporte', module: '' },
    ],
  },
]

// Sem preferência salva, todos os grupos começam abertos (como no visual Pulso).
// Grupos abertos pelo usuário — guardados para continuarem abertos ao trocar de página (a sidebar
// remonta a cada rota) e depois de recarregar.
// v2: os grupos foram renomeados (Home, Operação, Clientes, Quadras, Marketing, Gestão, Configurações, Suporte).
const OPEN_GROUPS_KEY = 'arenahub:menu-open-groups-v2'
function loadOpenGroups(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(OPEN_GROUPS_KEY) ?? 'null')
    return Array.isArray(parsed) ? parsed.filter((g): g is string => typeof g === 'string') : groups.map((g) => g.title)
  } catch {
    return groups.map((g) => g.title)
  }
}
function saveOpenGroups(groups: string[]) {
  try {
    localStorage.setItem(OPEN_GROUPS_KEY, JSON.stringify(groups))
  } catch {
    // Sem armazenamento (navegação privada): o menu só não lembra o estado.
  }
}

function isItemActive(item: NavItem, pathname: string): boolean {
  if (item.end) return pathname === item.to
  return pathname === item.to || pathname.startsWith(item.to + '/')
}

// Cada página monta seu próprio <Layout> (e portanto sua própria <Sidebar>)
// em vez de um layout persistente com <Outlet> — então a sidebar inteira
// remonta a cada troca de rota. Sem isso, o scroll do menu voltava pro topo
// toda vez que o usuário clicava num item mais abaixo na lista.
let savedNavScrollTop = 0

const navClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex items-center gap-3 px-4 py-2.5 mx-2 rounded-lg text-sm font-medium transition-colors',
    isActive ? 'bg-nav-active text-nav-active-fg' : 'text-rail-fg hover:bg-rail-2',
  )

// Item dentro de um grupo aberto: um pouco recuado, como na referência.
const subNavClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex items-center gap-3 px-3 h-9 rounded-[10px] text-[13px] font-medium transition-colors',
    isActive ? 'bg-nav-active text-nav-active-fg font-semibold' : 'text-rail-muted hover:bg-rail-2 hover:text-rail-fg',
  )

export function Sidebar() {
  const { user, refreshToken, clearAuth, hasModule } = useAuthStore()
  const { sidebarOpen, toggleSidebar, setSidebarOpen, darkMode, toggleDarkMode } = useUIStore()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const navRef = useRef<HTMLElement>(null)
  // Abre também o grupo da página atual (a sidebar remonta a cada rota), sem impedir de fechá-lo.
  const [openGroups, setOpenGroups] = useState<string[]>(() => {
    const saved = loadOpenGroups()
    const active = groups.find((g) => g.items.some((i) => isItemActive(i, pathname)))?.title
    return active && !saved.includes(active) ? [...saved, active] : saved
  })

  function toggleGroup(title: string) {
    setOpenGroups((prev) => {
      const next = prev.includes(title) ? prev.filter((g) => g !== title) : [...prev, title]
      saveOpenGroups(next)
      return next
    })
  }

  // Restaura o scroll salvo antes do navegador pintar o novo menu — evita o
  // "pulo" visível pro topo seguido de um salto de volta pra posição certa.
  useLayoutEffect(() => {
    if (navRef.current) navRef.current.scrollTop = savedNavScrollTop
  }, [])

  const isAdmin = user?.role === 'ADMIN'

  const visibleGroups = groups
    .map((g) => ({ ...g, items: g.items.filter((i) => (!i.module || hasModule(i.module)) && (!i.adminOnly || isAdmin)) }))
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
          // Visual Pulso: no desktop a barra lateral flutua, com cantos arredondados e borda.
          'fixed top-0 left-0 h-screen h-dvh z-30 flex flex-col bg-rail text-rail-fg transition-all duration-200 overflow-hidden',
          'lg:top-3 lg:left-3 lg:h-[calc(100dvh-1.5rem)] lg:rounded-[22px] lg:border lg:border-border',
          sidebarOpen ? 'w-[248px]' : 'w-0 overflow-hidden lg:w-16',
        )}
      >
        <div className="flex items-center gap-3 px-4 h-[68px] shrink-0">
          <button
            onClick={toggleSidebar}
            className="p-1 rounded-lg hover:bg-rail-2 transition-colors lg:flex hidden shrink-0"
          >
            <Menu size={20} />
          </button>
          {sidebarOpen && <MTLogo size="sm" />}
        </div>

        <ArenaSwitcher collapsed={!sidebarOpen} />

        <nav
          ref={navRef}
          onScroll={(e) => { savedNavScrollTop = e.currentTarget.scrollTop }}
          className="flex-1 py-3 flex flex-col gap-2 overflow-y-auto [&::-webkit-scrollbar]:hidden"
          style={{ scrollbarWidth: 'none' }}
        >
          {visibleGroups.map((group, index) => {
            // Menu recolhido (só ícones): sem cabeçalhos, todos os itens visíveis.
            if (!sidebarOpen) {
              return (
                <div key={group.title} className="flex flex-col gap-0.5">
                  {index > 0 && <div className="my-2 mx-4 border-t border-rail-2" />}
                  {group.items.map(({ to, icon: Icon, label, end }) => (
                    <NavLink key={to} to={to} end={end} className={navClass} title={label}>
                      <Icon size={18} className="shrink-0" />
                    </NavLink>
                  ))}
                </div>
              )
            }

            const open = openGroups.includes(group.title)
            const panelId = `menu-group-${group.title}`
            return (
              <div key={group.title} className="flex flex-col gap-0.5 px-3">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.title)}
                  aria-expanded={open}
                  aria-controls={panelId}
                  // Visual Pulso: rótulo pequeno em caixa alta, sem caixa nem faixa colorida; continua abrindo e fechando.
                  className="flex items-center gap-2 w-full h-7 px-3 rounded-lg text-left text-rail-muted hover:text-rail-fg transition-colors"
                >
                  <span className="flex-1 min-w-0 truncate text-[10px] font-medium uppercase tracking-[0.12em]">
                    {group.title}
                  </span>
                  <ChevronRight
                    size={13}
                    className={cn('shrink-0 transition-transform duration-200', open && 'rotate-90')}
                    aria-hidden
                  />
                </button>
                {open && (
                  <div id={panelId} className="flex flex-col gap-0.5 pb-1">
                    {group.items.map(({ to, icon: Icon, label, end }) => (
                      <NavLink key={to} to={to} end={end} className={subNavClass}>
                        <Icon size={17} className="shrink-0" />
                        <span>{label}</span>
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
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
                <p className="text-sm font-medium text-rail-fg truncate">{user.name}</p>
                <p className="text-xs text-rail-muted truncate">{user.email}</p>
                <p className="text-xs text-rail-muted capitalize">{user.role === 'ADMIN' ? 'Administrador' : 'Operador'}</p>
              </div>
            </NavLink>
          )}
          <button
            onClick={toggleDarkMode}
            title={darkMode ? 'Desativar modo escuro' : 'Ativar modo escuro'}
            className="flex items-center gap-3 w-full px-2 py-2 rounded-lg text-sm text-rail-fg hover:bg-rail-2 transition-colors mb-1"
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
            className="flex items-center gap-3 w-full px-2 py-2 rounded-lg text-sm text-rail-fg hover:bg-rail-2 transition-colors"
          >
            <LogOut size={18} className="shrink-0" />
            {sidebarOpen && <span>Sair</span>}
          </button>
        </div>
      </aside>
    </>
  )
}

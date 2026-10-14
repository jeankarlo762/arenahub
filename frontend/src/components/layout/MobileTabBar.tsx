import { NavLink } from 'react-router-dom'
import { LayoutDashboard, CalendarDays, ClipboardList, Users, Menu } from 'lucide-react'
import { cn } from '../../utils/cn'
import { useAuthStore } from '../../store/auth.store'
import { useUIStore } from '../../store/ui.store'

const tabs = [
  { to: '/',          icon: LayoutDashboard, label: 'Hoje',     module: null, end: true },
  { to: '/bookings',  icon: CalendarDays,    label: 'Agenda',   module: 'bookings' },
  { to: '/comandas',  icon: ClipboardList,   label: 'Comandas', module: 'comandas' },
  { to: '/clients',   icon: Users,           label: 'Clientes', module: 'clients' },
]

// Barra de abas fixa do celular (< lg). "Mais" abre a Sidebar com todos os grupos.
export function MobileTabBar() {
  const { hasModule } = useAuthStore()
  const { toggleSidebar } = useUIStore()
  const visible = tabs.filter((t) => !t.module || hasModule(t.module))

  return (
    <nav className="lg:hidden fixed bottom-0 inset-x-0 z-20 flex bg-rail border-t border-rail-2 pb-[env(safe-area-inset-bottom)]">
      {visible.map(({ to, icon: Icon, label, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            cn(
              'flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[56px] text-[11px] font-semibold italic transition-colors',
              isActive ? 'text-white' : 'text-rail-muted',
            )
          }
        >
          {({ isActive }) => (
            <>
              <Icon size={20} className={isActive ? 'text-primary-500' : undefined} />
              <span>{label}</span>
            </>
          )}
        </NavLink>
      ))}
      <button
        onClick={toggleSidebar}
        className="flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[56px] text-[11px] font-semibold italic text-rail-muted"
      >
        <Menu size={20} />
        <span>Mais</span>
      </button>
    </nav>
  )
}

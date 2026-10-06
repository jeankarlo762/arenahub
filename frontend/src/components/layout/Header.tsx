import { Menu } from 'lucide-react'
import { useUIStore } from '../../store/ui.store'
import { NotificationBell } from '../ui/NotificationBell'
import { SupportTicketButton } from '../ui/SupportTicketButton'
import { TemporaryAccessBadge } from './TemporaryAccessBadge'
import { ThemeToggle } from '../ui/ThemeToggle'
import { HeaderClock } from './HeaderClock'

interface HeaderProps {
  title: string
  breadcrumb?: string
}

export function Header({ title, breadcrumb }: HeaderProps) {
  const { toggleSidebar } = useUIStore()

  return (
    <header className="relative h-[calc(4rem_+_env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] flex items-center gap-4 px-6 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 shrink-0">
      <button
        onClick={toggleSidebar}
        aria-label="Abrir menu"
        className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-400 transition-colors lg:hidden"
      >
        <Menu size={20} />
      </button>
      <div className="min-w-0 flex-1 overflow-hidden">
        {breadcrumb && <p className="text-xs text-gray-400 dark:text-gray-500 truncate">{breadcrumb}</p>}
        <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100 truncate">{title}</h1>
      </div>
      {/* Relógio centralizado no navbar (md+); no celular vai compacto ao lado dos ícones */}
      <div className="hidden md:block absolute left-1/2 -translate-x-1/2 pointer-events-none">
        <HeaderClock />
      </div>
      <div className="ml-auto flex items-center gap-3">
        <div className="md:hidden"><HeaderClock compact /></div>
        <TemporaryAccessBadge />
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <SupportTicketButton />
          <NotificationBell />
        </div>
      </div>
    </header>
  )
}

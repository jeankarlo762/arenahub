import { Menu } from 'lucide-react'
import { useUIStore } from '../../store/ui.store'
import { NotificationBell } from '../ui/NotificationBell'
import { SupportTicketButton } from '../ui/SupportTicketButton'
import { TemporaryAccessBadge } from './TemporaryAccessBadge'
import { ThemeToggle } from '../ui/ThemeToggle'
import { HeaderClock } from './HeaderClock'
import { NewMenu } from './NewMenu'

interface HeaderProps {
  title: string
  breadcrumb?: string
}

export function Header({ title, breadcrumb }: HeaderProps) {
  const { toggleSidebar } = useUIStore()

  return (
    <header className="relative h-16 flex items-center gap-4 px-6 bg-surface border-b border-border shrink-0">
      <button
        onClick={toggleSidebar}
        className="p-1.5 rounded-lg hover:bg-surface-hover text-fg-muted transition-colors lg:hidden"
      >
        <Menu size={20} />
      </button>
      <div className="min-w-0 flex-1 overflow-hidden">
        {breadcrumb && <p className="text-xs text-fg-muted truncate">{breadcrumb}</p>}
        <h1 className="text-xl font-extrabold italic text-fg truncate">{title}</h1>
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
        <NewMenu />
      </div>
    </header>
  )
}

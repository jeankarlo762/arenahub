import { Menu } from 'lucide-react'
import { useUIStore } from '../../store/ui.store'
import { NotificationBell } from '../ui/NotificationBell'
import { SupportTicketButton } from '../ui/SupportTicketButton'
import { TemporaryAccessBadge } from './TemporaryAccessBadge'
import { ThemeToggle } from '../ui/ThemeToggle'
import { HeaderClock } from './HeaderClock'
import { NewMenu } from './NewMenu'
import { HeaderSearch } from './HeaderSearch'

interface HeaderProps {
  title: string
  breadcrumb?: string
}

export function Header({ title, breadcrumb }: HeaderProps) {
  const { toggleSidebar } = useUIStore()

  return (
    <header className="relative h-16 flex items-center gap-2 sm:gap-4 px-3 sm:px-6 bg-surface border-b border-border lg:bg-transparent lg:border-b-0 shrink-0">
      <button
        onClick={toggleSidebar}
        aria-label="Abrir menu"
        className="p-2 -ml-1 rounded-lg hover:bg-surface-hover text-fg-muted transition-colors lg:hidden shrink-0"
      >
        <Menu size={20} />
      </button>
      <div className="min-w-0 flex-1 overflow-hidden">
        {breadcrumb && <p className="text-xs text-fg-muted truncate">{breadcrumb}</p>}
        <h1 className="text-xl font-semibold tracking-tight text-fg truncate">{title}</h1>
      </div>
      {/* Busca centralizada (≥1240px, como no protótipo). Abaixo disso o relógio ocupa o centro (md+); no celular vai compacto ao lado dos ícones */}
      <div className="hidden min-[1240px]:block absolute left-1/2 -translate-x-1/2">
        <HeaderSearch />
      </div>
      <div className="hidden md:block min-[1240px]:hidden absolute left-1/2 -translate-x-1/2 pointer-events-none">
        <HeaderClock />
      </div>
      <div className="ml-auto flex items-center gap-1.5 sm:gap-3 shrink-0">
        <div className="md:hidden"><HeaderClock compact /></div>
        <div className="hidden min-[1240px]:block"><HeaderClock /></div>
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

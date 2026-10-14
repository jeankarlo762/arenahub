import { Menu, ChevronRight } from 'lucide-react'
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
    <header className="relative z-10 flex h-16 shrink-0 items-center gap-3 border-b border-border/80 bg-surface/80 px-4 backdrop-blur-md supports-[backdrop-filter]:bg-surface/70 sm:px-6 lg:px-8">
      <button
        onClick={toggleSidebar}
        className="btn-press -ml-1 rounded-lg p-2 text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg lg:hidden"
        aria-label="Abrir menu"
      >
        <Menu size={20} />
      </button>
      <div className="min-w-0 flex-1 overflow-hidden">
        {breadcrumb && (
          <p className="flex items-center gap-1 truncate text-xs font-medium text-fg-muted">
            {breadcrumb} <ChevronRight size={12} className="shrink-0 opacity-60" />
          </p>
        )}
        <h1 key={title} className="animate-fade-in truncate text-lg font-extrabold italic tracking-tight text-fg sm:text-xl">
          {title}
        </h1>
      </div>
      {/* Relógio centralizado no navbar (md+); no celular vai compacto ao lado dos ícones */}
      <div className="pointer-events-none absolute left-1/2 hidden -translate-x-1/2 md:block">
        <HeaderClock />
      </div>
      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        <div className="md:hidden"><HeaderClock compact /></div>
        <TemporaryAccessBadge />
        <div className="flex items-center gap-0.5">
          <ThemeToggle />
          <SupportTicketButton />
          <NotificationBell />
        </div>
      </div>
    </header>
  )
}

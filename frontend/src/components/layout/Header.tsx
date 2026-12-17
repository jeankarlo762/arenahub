import { Menu } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useUIStore } from '../../store/ui.store'
import { useAuthStore } from '../../store/auth.store'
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

const initials = (name: string) => name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()

// Visual Pulso: no desktop a barra traz a busca em pílula à esquerda e a conta à direita; o título da
// página fica no conteúdo (Layout). No celular o título continua aqui, ao lado do botão do menu.
export function Header({ title, breadcrumb }: HeaderProps) {
  const { toggleSidebar } = useUIStore()
  const user = useAuthStore((s) => s.user)

  return (
    <header className="h-16 flex items-center gap-2 sm:gap-4 px-3 sm:px-7 bg-surface border-b border-border lg:bg-transparent lg:border-b-0 shrink-0">
      <button
        onClick={toggleSidebar}
        aria-label="Abrir menu"
        className="p-2 -ml-1 rounded-lg hover:bg-surface-hover text-fg-muted transition-colors lg:hidden shrink-0"
      >
        <Menu size={20} />
      </button>
      <div className="min-w-0 flex-1 overflow-hidden lg:hidden">
        {breadcrumb && <p className="text-xs text-fg-muted truncate">{breadcrumb}</p>}
        <h1 className="text-xl font-semibold tracking-tight text-fg truncate">{title}</h1>
      </div>
      <div className="hidden lg:block">
        <HeaderSearch />
      </div>
      <div className="ml-auto flex items-center gap-1.5 sm:gap-3 shrink-0">
        <div className="md:hidden"><HeaderClock compact /></div>
        <div className="hidden md:block"><HeaderClock /></div>
        <TemporaryAccessBadge />
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <SupportTicketButton />
          <NotificationBell />
        </div>
        <NewMenu />
        {user && (
          <Link
            to="/minha-conta"
            title="Minha conta"
            className="hidden xl:flex items-center gap-2.5 h-10 pl-1 pr-4 rounded-full border border-border bg-surface hover:bg-surface-hover transition-colors"
          >
            <span className="w-8 h-8 rounded-full bg-surface-hover flex items-center justify-center text-[11px] font-semibold text-link">
              {initials(user.name)}
            </span>
            <span className="text-sm font-medium text-fg max-w-[140px] truncate">{user.name.split(' ')[0]}</span>
          </Link>
        )}
      </div>
    </header>
  )
}

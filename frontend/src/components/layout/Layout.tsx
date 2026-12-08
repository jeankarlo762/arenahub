import { ReactNode } from 'react'
import { Sidebar } from './Sidebar'
import { Header } from './Header'
import { MobileTabBar } from './MobileTabBar'
import { useUIStore } from '../../store/ui.store'
import { useArenaTheme } from '../../hooks/useArenaTheme'
import { cn } from '../../utils/cn'

interface LayoutProps {
  children: ReactNode
  title: string
  /** Linha de apoio abaixo do título (visual Pulso). */
  subtitle?: string
  breadcrumb?: string
  /** A página monta o próprio cabeçalho (ex.: saudação do Dashboard): não repete o título no conteúdo. */
  hideTitle?: boolean
}

export function Layout({ children, title, subtitle, breadcrumb, hideTitle = false }: LayoutProps) {
  const { sidebarOpen } = useUIStore()
  useArenaTheme()

  return (
    <div className="flex h-screen h-dvh bg-background overflow-hidden">
      <Sidebar />
      <div
        className={cn(
          'flex flex-col flex-1 min-w-0 transition-all duration-200',
          sidebarOpen ? 'lg:ml-[272px]' : 'lg:ml-[88px]',
        )}
      >
        <Header title={title} breadcrumb={breadcrumb} />
        <main className="flex-1 overflow-y-auto px-3.5 pt-4 pb-24 sm:px-7 sm:py-6 lg:pt-2 lg:pb-6">
          {/* Visual Pulso: no desktop o título fica no conteúdo, abaixo da barra de busca (no celular segue no cabeçalho). */}
          {!hideTitle && (
            <div className="hidden lg:block mb-5">
              {breadcrumb && <p className="text-xs text-fg-muted">{breadcrumb}</p>}
              <h1 className="text-2xl font-semibold tracking-tight text-fg">{title}</h1>
              {subtitle && <p className="text-sm text-fg-muted">{subtitle}</p>}
            </div>
          )}
          {children}
        </main>
        <MobileTabBar />
      </div>
    </div>
  )
}

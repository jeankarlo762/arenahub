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
  breadcrumb?: string
}

export function Layout({ children, title, breadcrumb }: LayoutProps) {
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
        <main className="flex-1 overflow-y-auto px-3.5 pt-4 pb-24 sm:px-7 sm:py-6 lg:pb-6">{children}</main>
        <MobileTabBar />
      </div>
    </div>
  )
}

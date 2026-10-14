import { ReactNode } from 'react'
import { Sidebar } from './Sidebar'
import { Header } from './Header'
import { useUIStore } from '../../store/ui.store'
import { cn } from '../../utils/cn'

interface LayoutProps {
  children: ReactNode
  title: string
  breadcrumb?: string
}

export function Layout({ children, title, breadcrumb }: LayoutProps) {
  const { sidebarOpen } = useUIStore()

  return (
    <div className="mk-app flex h-screen bg-background overflow-hidden">
      <Sidebar />
      <div
        className={cn(
          'flex flex-col flex-1 min-w-0 transition-[margin] duration-300 ease-out',
          sidebarOpen ? 'lg:ml-64' : 'lg:ml-[72px]',
        )}
      >
        <Header title={title} breadcrumb={breadcrumb} />
        <main className="flex-1 overflow-y-auto">
          {/* Cada tela monta o próprio <Layout>, então esta div nasce a cada
              troca de rota e a entrada em cascata roda uma vez por tela. */}
          <div className="page-enter mx-auto w-full max-w-[1600px] p-4 sm:p-6 lg:p-8">{children}</div>
        </main>
      </div>
    </div>
  )
}

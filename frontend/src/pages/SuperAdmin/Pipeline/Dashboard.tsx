import { LayoutDashboard } from 'lucide-react'
import { SuperAdminLayout } from '../SuperAdminLayout'

export default function ComercialDashboardPage() {
  return (
    <SuperAdminLayout title="Dashboard" subtitle="Módulo Comercial">
      <div className="bg-white rounded-xl border border-gray-200 flex flex-col items-center justify-center gap-3 py-16 text-gray-400">
        <LayoutDashboard size={40} className="opacity-30" />
        <p className="text-sm text-center max-w-sm">
          Aguardando você descrever quais números/gráficos do funil comercial devem entrar aqui para eu implementar.
        </p>
      </div>
    </SuperAdminLayout>
  )
}

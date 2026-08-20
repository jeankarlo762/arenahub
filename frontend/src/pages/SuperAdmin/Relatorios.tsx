import { BarChart3 } from 'lucide-react'
import { SuperAdminLayout } from './SuperAdminLayout'

export default function RelatoriosPage() {
  return (
    <SuperAdminLayout title="Relatórios" subtitle="Módulo Financeiro">
      <div className="bg-white rounded-xl border border-gray-200 flex flex-col items-center justify-center gap-3 py-16 text-gray-400">
        <BarChart3 size={40} className="opacity-30" />
        <p className="text-sm text-center max-w-sm">
          Aguardando você descrever quais relatórios/gráficos devem entrar aqui
          para eu implementar.
        </p>
      </div>
    </SuperAdminLayout>
  )
}

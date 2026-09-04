import { Kanban } from 'lucide-react'
import { SuperAdminLayout } from '../SuperAdminLayout'

export default function SuporteKanbanPage() {
  return (
    <SuperAdminLayout title="Kanban" subtitle="Módulo Suporte">
      <div className="bg-white rounded-xl border border-gray-200 flex flex-col items-center justify-center gap-3 py-16 text-gray-400">
        <Kanban size={40} className="opacity-30" />
        <p className="text-sm text-center max-w-sm">
          Aguardando você descrever as colunas/etapas do fluxo de tickets para eu implementar o board.
        </p>
      </div>
    </SuperAdminLayout>
  )
}

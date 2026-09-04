import { Archive } from 'lucide-react'
import { SuperAdminLayout } from '../SuperAdminLayout'

export default function SuporteClientesArquivadosPage() {
  return (
    <SuperAdminLayout title="Clientes arquivados" subtitle="Módulo Suporte">
      <div className="bg-white rounded-xl border border-gray-200 flex flex-col items-center justify-center gap-3 py-16 text-gray-400">
        <Archive size={40} className="opacity-30" />
        <p className="text-sm text-center max-w-sm">
          Aguardando você descrever o que "clientes arquivados" significa dentro do módulo de Suporte para eu implementar.
        </p>
      </div>
    </SuperAdminLayout>
  )
}

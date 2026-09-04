import { Settings } from 'lucide-react'
import { SuperAdminLayout } from '../SuperAdminLayout'

export default function SuporteConfiguracoesPage() {
  return (
    <SuperAdminLayout title="Configurações" subtitle="Módulo Suporte">
      <div className="bg-white rounded-xl border border-gray-200 flex flex-col items-center justify-center gap-3 py-16 text-gray-400">
        <Settings size={40} className="opacity-30" />
        <p className="text-sm text-center max-w-sm">
          Nenhuma configuração definida ainda. Me diga o que deve entrar aqui para eu implementar.
        </p>
      </div>
    </SuperAdminLayout>
  )
}

import { Settings } from 'lucide-react'
import { SuperAdminLayout } from './SuperAdminLayout'

export default function ComercialConfiguracoesPage() {
  return (
    <SuperAdminLayout title="Configurações" subtitle="Configurações do módulo Comercial (Pipeline)">
      <div className="bg-white rounded-xl border border-gray-200 flex flex-col items-center justify-center gap-3 py-16 text-gray-400">
        <Settings size={40} className="opacity-30" />
        <p className="text-sm text-center max-w-sm">
          Nenhuma configuração definida ainda. Me diga o que deve entrar aqui
          (ex: template padrão de contrato, texto padrão do briefing, valores
          sugeridos) que eu implemento.
        </p>
      </div>
    </SuperAdminLayout>
  )
}

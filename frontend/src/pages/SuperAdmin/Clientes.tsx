import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { UserCheck, Search, ExternalLink, Phone, Mail } from 'lucide-react'
import { SuperAdminLayout } from './SuperAdminLayout'
import { Spinner } from '../../components/ui/Spinner'
import { PipelineLead } from '../../types/pipeline'
import * as pipelineApi from '../../api/pipeline.api'

export default function ClientesPage() {
  const [leads, setLeads] = useState<PipelineLead[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  useEffect(() => {
    pipelineApi.listLeads(true)
      .then((all) => setLeads(all.filter((l) => l.stage === 'ATIVO' && !l.archived)))
      .catch(() => toast.error('Erro ao carregar clientes'))
      .finally(() => setLoading(false))
  }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return leads
    return leads.filter((l) => l.arenaName.toLowerCase().includes(q) || l.contactName.toLowerCase().includes(q) || l.email.toLowerCase().includes(q))
  }, [leads, search])

  return (
    <SuperAdminLayout title="Clientes" subtitle="Leads do Pipeline que já viraram cliente ativo">
      <div className="relative mb-4">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Pesquisar por arena, contato ou email..."
          className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-gray-200 bg-white focus:border-orange-400 focus:ring-2 focus:ring-orange-100 outline-none"
        />
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16 gap-3">
            <Spinner size="md" />
            <span className="text-sm text-gray-400">Carregando clientes...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-gray-400">
            <UserCheck size={40} className="opacity-30" />
            <p className="text-sm">{search ? 'Nenhum cliente encontrado' : 'Nenhum lead chegou na etapa Ativo ainda'}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50">
                  {['Arena', 'Contato', 'Email', 'Telefone', 'Tenant', 'Ativo desde'].map((h) => (
                    <th key={h} className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((lead) => (
                  <tr key={lead.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50 transition-colors">
                    <td className="px-5 py-4 text-sm font-semibold text-gray-900">{lead.arenaName}</td>
                    <td className="px-5 py-4 text-sm text-gray-600">{lead.contactName}</td>
                    <td className="px-5 py-4 text-sm text-gray-600"><span className="inline-flex items-center gap-1"><Mail size={12} className="text-gray-400" />{lead.email}</span></td>
                    <td className="px-5 py-4 text-sm text-gray-600"><span className="inline-flex items-center gap-1"><Phone size={12} className="text-gray-400" />{lead.phone}</span></td>
                    <td className="px-5 py-4 text-sm text-gray-600">{lead.tenant?.name ?? '—'}</td>
                    <td className="px-5 py-4 text-sm text-gray-500">
                      <div className="flex items-center justify-between gap-2">
                        {new Date(lead.updatedAt).toLocaleDateString('pt-BR')}
                        {lead.tenantId && (
                          <Link to="/superadmin/tenants" className="text-orange-600 hover:text-orange-700 inline-flex items-center gap-1 text-xs shrink-0">
                            Ver tenant <ExternalLink size={11} />
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </SuperAdminLayout>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { UserCheck, Search, ExternalLink, Phone, Mail } from 'lucide-react'
import { SuperAdminLayout } from './SuperAdminLayout'
import { Spinner } from '../../components/ui/Spinner'
import { PipelineLead, StageConfig } from '../../types/pipeline'
import * as pipelineApi from '../../api/pipeline.api'
import { LeadDetailDrawer } from './Pipeline/LeadDetailDrawer'
import { LeadFormModal } from './Pipeline/LeadFormModal'

export default function ClientesPage() {
  const [leads, setLeads] = useState<PipelineLead[]>([])
  const [stages, setStages] = useState<StageConfig[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [detailLeadId, setDetailLeadId] = useState<string | null>(null)
  const [editLead, setEditLead] = useState<PipelineLead | null>(null)

  useEffect(() => {
    Promise.all([pipelineApi.listLeads(true), pipelineApi.listStageConfigs()])
      .then(([all, stageConfigs]) => {
        setLeads(all.filter((l) => l.stage === 'ENTREGA_RECENTE' && !l.archived))
        setStages(stageConfigs)
      })
      .catch(() => toast.error('Erro ao carregar clientes'))
      .finally(() => setLoading(false))
  }, [])

  function updateLeadInList(updated: PipelineLead) {
    setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)))
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return leads
    return leads.filter((l) => l.arenaName.toLowerCase().includes(q) || l.contactName.toLowerCase().includes(q) || l.email.toLowerCase().includes(q))
  }, [leads, search])

  return (
    <SuperAdminLayout title="Clientes" subtitle="Leads do Pipeline que já viraram cliente ativo">
      <div className="relative mb-4">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Pesquisar por arena, contato ou email..."
          className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:border-orange-400 focus:ring-2 focus:ring-orange-100 dark:focus:ring-orange-900/30 outline-none"
        />
      </div>

      <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16 gap-3">
            <Spinner size="md" />
            <span className="text-sm text-gray-400 dark:text-gray-500">Carregando clientes...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-gray-400 dark:text-gray-500">
            <UserCheck size={40} className="opacity-30" />
            <p className="text-sm">{search ? 'Nenhum cliente encontrado' : 'Nenhum lead chegou na etapa Ativo ainda'}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800">
                  {['Arena', 'Contato', 'Email', 'Telefone', 'Tenant', 'Ativo desde'].map((h) => (
                    <th key={h} className="text-left px-5 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((lead) => (
                  <tr
                    key={lead.id}
                    onClick={() => setDetailLeadId(lead.id)}
                    className="border-b border-gray-50 dark:border-gray-800 last:border-0 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                  >
                    <td className="px-5 py-4 text-sm font-semibold text-gray-900 dark:text-gray-100">{lead.arenaName}</td>
                    <td className="px-5 py-4 text-sm text-gray-600 dark:text-gray-400">{lead.contactName}</td>
                    <td className="px-5 py-4 text-sm text-gray-600 dark:text-gray-400"><span className="inline-flex items-center gap-1"><Mail size={12} className="text-gray-400 dark:text-gray-500" />{lead.email}</span></td>
                    <td className="px-5 py-4 text-sm text-gray-600 dark:text-gray-400"><span className="inline-flex items-center gap-1"><Phone size={12} className="text-gray-400 dark:text-gray-500" />{lead.phone}</span></td>
                    <td className="px-5 py-4 text-sm text-gray-600 dark:text-gray-400">{lead.tenant?.name ?? '—'}</td>
                    <td className="px-5 py-4 text-sm text-gray-500 dark:text-gray-400">
                      <div className="flex items-center justify-between gap-2">
                        {new Date(lead.updatedAt).toLocaleDateString('pt-BR')}
                        {lead.tenantId && (
                          <Link
                            to="/superadmin/tenants"
                            onClick={(e) => e.stopPropagation()}
                            className="text-orange-600 hover:text-orange-700 inline-flex items-center gap-1 text-xs shrink-0"
                          >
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

      <LeadDetailDrawer
        leadId={detailLeadId}
        open={!!detailLeadId}
        stages={stages}
        onClose={() => setDetailLeadId(null)}
        onEdit={(lead) => { setDetailLeadId(null); setEditLead(lead) }}
        onUpdated={updateLeadInList}
      />

      <LeadFormModal
        open={!!editLead}
        lead={editLead}
        onClose={() => setEditLead(null)}
        onSubmit={async (data) => {
          if (!editLead) return
          updateLeadInList(await pipelineApi.updateLead(editLead.id, data))
          toast.success('Cliente atualizado')
          setEditLead(null)
        }}
      />
    </SuperAdminLayout>
  )
}

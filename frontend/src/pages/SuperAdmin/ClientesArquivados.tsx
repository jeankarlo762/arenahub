import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { Archive, Search, ArchiveRestore, Phone, Mail } from 'lucide-react'
import { SuperAdminLayout } from './SuperAdminLayout'
import { Spinner } from '../../components/ui/Spinner'
import { STAGE_LABELS, PipelineLead } from '../../types/pipeline'
import * as pipelineApi from '../../api/pipeline.api'

export default function ClientesArquivadosPage() {
  const [leads, setLeads] = useState<PipelineLead[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [restoringId, setRestoringId] = useState<string | null>(null)

  async function load() {
    setLoading(true)
    try {
      const all = await pipelineApi.listLeads(true)
      setLeads(all.filter((l) => l.archived))
    } catch {
      toast.error('Erro ao carregar leads arquivados')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return leads
    return leads.filter((l) => l.arenaName.toLowerCase().includes(q) || l.contactName.toLowerCase().includes(q) || l.email.toLowerCase().includes(q))
  }, [leads, search])

  async function handleRestore(lead: PipelineLead) {
    setRestoringId(lead.id)
    try {
      await pipelineApi.archiveLead(lead.id, false)
      toast.success('Lead desarquivado — voltou pro Pipeline')
      setLeads((prev) => prev.filter((l) => l.id !== lead.id))
    } catch {
      toast.error('Erro ao desarquivar')
    } finally {
      setRestoringId(null)
    }
  }

  return (
    <SuperAdminLayout title="Clientes arquivados" subtitle="Leads do Pipeline marcados como perdidos/arquivados">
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
            <span className="text-sm text-gray-400">Carregando...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-gray-400">
            <Archive size={40} className="opacity-30" />
            <p className="text-sm">{search ? 'Nenhum lead encontrado' : 'Nenhum lead arquivado'}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50">
                  {['Arena', 'Contato', 'Email', 'Telefone', 'Etapa ao arquivar', 'Ações'].map((h) => (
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
                    <td className="px-5 py-4">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-600">
                        {STAGE_LABELS[lead.stage]}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <button
                        onClick={() => handleRestore(lead)}
                        disabled={restoringId === lead.id}
                        className="text-xs font-medium px-3 py-1.5 rounded-lg text-green-600 bg-green-50 hover:bg-green-100 transition-colors disabled:opacity-50 inline-flex items-center gap-1"
                      >
                        {restoringId === lead.id ? <Spinner size="sm" /> : <><ArchiveRestore size={12} />Desarquivar</>}
                      </button>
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

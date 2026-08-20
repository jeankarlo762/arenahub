import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Plus, Archive } from 'lucide-react'
import { SuperAdminLayout } from '../SuperAdminLayout'
import { Spinner } from '../../../components/ui/Spinner'
import { Button } from '../../../components/ui/Button'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog'
import { PipelineBoard } from './PipelineBoard'
import { LeadFormModal } from './LeadFormModal'
import { ContractPanelModal } from './ContractPanelModal'
import { ScheduleDeliveryModal } from './ScheduleDeliveryModal'
import { PipelineLead, PipelineStage } from '../../../types/pipeline'
import * as pipelineApi from '../../../api/pipeline.api'

function errMsg(err: unknown): string | undefined {
  return err && typeof err === 'object' && 'response' in err
    ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
    : undefined
}

export default function PipelinePage() {
  const navigate = useNavigate()
  const [leads, setLeads] = useState<PipelineLead[]>([])
  const [loading, setLoading] = useState(true)
  const [showArchived, setShowArchived] = useState(false)

  const [formOpen, setFormOpen] = useState(false)
  const [editLead, setEditLead] = useState<PipelineLead | null>(null)
  const [contractLead, setContractLead] = useState<PipelineLead | null>(null)
  const [deliveryLead, setDeliveryLead] = useState<PipelineLead | null>(null)
  const [deliveredConfirmLead, setDeliveredConfirmLead] = useState<PipelineLead | null>(null)
  const [markingDelivered, setMarkingDelivered] = useState(false)

  async function load() {
    setLoading(true)
    try {
      setLeads(await pipelineApi.listLeads(showArchived))
    } catch {
      toast.error('Erro ao carregar o pipeline')
    } finally {
      setLoading(false)
    }
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [showArchived])

  function updateLeadInList(updated: PipelineLead) {
    setLeads((prev) => {
      if (updated.archived && !showArchived) return prev.filter((l) => l.id !== updated.id)
      const exists = prev.some((l) => l.id === updated.id)
      return exists ? prev.map((l) => (l.id === updated.id ? updated : l)) : [updated, ...prev]
    })
  }

  async function patchStage(id: string, stage: PipelineStage) {
    try {
      updateLeadInList(await pipelineApi.changeStage(id, stage))
    } catch (err) {
      toast.error(errMsg(err) ?? 'Não foi possível mover o card')
    }
  }

  async function handleAdvance(lead: PipelineLead, target: PipelineStage) {
    if (target === lead.stage) return

    if (target === 'CONTRATO') {
      setContractLead(lead)
      return
    }

    if (target === 'CONFIGURACAO') {
      if (lead.contract?.status !== 'SIGNED') {
        toast.error('O contrato precisa estar assinado antes de ir para Configuração')
        return
      }
      try {
        updateLeadInList(await pipelineApi.changeStage(lead.id, 'CONFIGURACAO'))
        navigate(`/superadmin/pipeline/${lead.id}/configurar`)
      } catch (err) {
        toast.error(errMsg(err) ?? 'Não foi possível avançar')
      }
      return
    }

    if (target === 'ENTREGA') {
      if (!lead.tenantId) { toast.error('Configure a arena (etapa Configuração) antes de agendar a entrega'); return }
      if (!lead.scheduledDeliveryAt) { setDeliveryLead(lead); return }
      await patchStage(lead.id, 'ENTREGA')
      return
    }

    if (target === 'ENTREGA_RECENTE') {
      if (!lead.tenantId) { toast.error('Configure a arena antes de marcar como entregue'); return }
      if (!lead.deliveredAt) { setDeliveredConfirmLead(lead); return }
      await patchStage(lead.id, 'ENTREGA_RECENTE')
      return
    }

    if ((target === 'PRONTO' || target === 'ATIVO') && !lead.tenantId) {
      toast.error('Configure a arena (etapa Configuração) antes de avançar')
      return
    }

    await patchStage(lead.id, target)
  }

  async function handleConfirmDelivered() {
    if (!deliveredConfirmLead) return
    setMarkingDelivered(true)
    try {
      updateLeadInList(await pipelineApi.markDelivered(deliveredConfirmLead.id))
      setDeliveredConfirmLead(null)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao marcar como entregue')
    } finally {
      setMarkingDelivered(false)
    }
  }

  async function handleArchive(lead: PipelineLead) {
    try {
      updateLeadInList(await pipelineApi.archiveLead(lead.id, true))
      toast.success('Lead arquivado')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao arquivar')
    }
  }

  async function handleToggleFollowUp(lead: PipelineLead, milestone: 3 | 7 | 10 | 15, done: boolean) {
    try {
      updateLeadInList(await pipelineApi.toggleFollowUp(lead.id, milestone, done))
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao atualizar follow-up')
    }
  }

  async function handleFormSubmit(data: {
    arenaName: string; contactName: string; email: string; phone: string
    document?: string; address?: string; mrrValue: number; setupFee: number; notes?: string
  }) {
    try {
      if (editLead) {
        updateLeadInList(await pipelineApi.updateLead(editLead.id, data))
        toast.success('Lead atualizado')
      } else {
        updateLeadInList(await pipelineApi.createLead(data))
        toast.success('Lead criado')
      }
      setFormOpen(false)
      setEditLead(null)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao salvar lead')
    }
  }

  return (
    <SuperAdminLayout
      title="Pipeline"
      subtitle="Clientes em processo de onboarding, do cadastro até virarem arena ativa"
      action={
        <div className="flex items-center gap-2">
          <Button variant={showArchived ? 'primary' : 'secondary'} size="sm" onClick={() => setShowArchived((v) => !v)}>
            <Archive size={14} /> {showArchived ? 'Ocultar arquivados' : 'Mostrar arquivados'}
          </Button>
          <Button onClick={() => { setEditLead(null); setFormOpen(true) }}>
            <Plus size={16} /> Novo lead
          </Button>
        </div>
      }
    >
      {loading ? (
        <div className="flex items-center justify-center py-16 gap-3">
          <Spinner size="md" />
          <span className="text-sm text-gray-400">Carregando pipeline...</span>
        </div>
      ) : (
        <PipelineBoard
          leads={leads}
          onAdvance={handleAdvance}
          onEdit={(lead) => { setEditLead(lead); setFormOpen(true) }}
          onArchive={handleArchive}
          onToggleFollowUp={handleToggleFollowUp}
        />
      )}

      <LeadFormModal
        open={formOpen}
        lead={editLead}
        onClose={() => { setFormOpen(false); setEditLead(null) }}
        onSubmit={handleFormSubmit}
      />

      <ContractPanelModal
        open={!!contractLead}
        lead={contractLead}
        onClose={() => setContractLead(null)}
        onUpdated={(updated) => { updateLeadInList(updated); setContractLead(updated) }}
      />

      <ScheduleDeliveryModal
        open={!!deliveryLead}
        lead={deliveryLead}
        onClose={() => setDeliveryLead(null)}
        onUpdated={updateLeadInList}
      />

      <ConfirmDialog
        open={!!deliveredConfirmLead}
        onClose={() => setDeliveredConfirmLead(null)}
        onConfirm={handleConfirmDelivered}
        title="Marcar como entregue"
        message={`Confirmar que a entrega de "${deliveredConfirmLead?.arenaName}" foi feita agora? Isso inicia o acompanhamento de follow-up (3/7/10/15 dias).`}
        confirmLabel="Marcar como entregue"
        loading={markingDelivered}
      />
    </SuperAdminLayout>
  )
}

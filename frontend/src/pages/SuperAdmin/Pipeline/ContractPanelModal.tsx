import { useState } from 'react'
import toast from 'react-hot-toast'
import { FileText, Send, Download, CheckCircle2 } from 'lucide-react'
import { Modal } from '../../../components/ui/Modal'
import { Button } from '../../../components/ui/Button'
import { PipelineLead } from '../../../types/pipeline'
import * as pipelineApi from '../../../api/pipeline.api'
import * as contractsApi from '../../../api/contracts.api'

const STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Rascunho — ainda não enviado',
  SENT: 'Enviado — aguardando assinatura do cliente',
  SIGNED: 'Assinado',
  CANCELLED: 'Cancelado',
}

function errMsg(err: unknown): string | undefined {
  return err && typeof err === 'object' && 'response' in err
    ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
    : undefined
}

export function ContractPanelModal({ open, lead, onClose, onUpdated }: {
  open: boolean
  lead: PipelineLead | null
  onClose: () => void
  onUpdated: (lead: PipelineLead) => void
}) {
  const [loading, setLoading] = useState(false)
  const [markingSigned, setMarkingSigned] = useState(false)

  if (!lead) return null

  async function handleCreate() {
    if (!lead) return
    setLoading(true)
    try {
      const { lead: updated } = await pipelineApi.createLeadContract(lead.id)
      onUpdated(updated)
      toast.success('Contrato criado e vinculado')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao criar contrato')
    } finally {
      setLoading(false)
    }
  }

  async function handleSend() {
    if (!lead?.contractId) return
    setLoading(true)
    try {
      await contractsApi.sendContract(lead.contractId)
      // Além de enviar para assinatura por e-mail, baixa uma cópia local —
      // fica com o arquivo em mãos mesmo sem depender do e-mail chegar.
      await contractsApi.downloadContractPdf(lead.contractId, `contrato-${lead.arenaName}.pdf`)
      const updated = await pipelineApi.getLead(lead.id)
      onUpdated(updated)
      toast.success('Contrato enviado para assinatura e baixado')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao enviar contrato')
    } finally {
      setLoading(false)
    }
  }

  async function handleDownload() {
    if (!lead?.contractId) return
    try {
      await contractsApi.downloadContractPdf(lead.contractId, `contrato-${lead.arenaName}.pdf`)
    } catch {
      toast.error('Erro ao baixar PDF')
    }
  }

  async function handleMarkSigned() {
    if (!lead?.contractId) return
    setMarkingSigned(true)
    try {
      await contractsApi.markContractSigned(lead.contractId)
      const updated = await pipelineApi.getLead(lead.id)
      onUpdated(updated)
      toast.success('Contrato marcado como assinado')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao marcar como assinado')
    } finally {
      setMarkingSigned(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={`Contrato — ${lead.arenaName}`} size="sm">
      <div className="flex flex-col gap-4">
        {!lead.contract ? (
          <>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Nenhum contrato vinculado ainda. Ele será criado a partir dos dados de contato do Cadastro
              ({lead.contactName}, {lead.email}).
            </p>
            <Button onClick={handleCreate} loading={loading}>
              <FileText size={16} /> Criar contrato
            </Button>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2 text-sm">
              {lead.contract.status === 'SIGNED' ? (
                <CheckCircle2 size={16} className="text-green-600" />
              ) : (
                <FileText size={16} className="text-gray-400" />
              )}
              <span className={lead.contract.status === 'SIGNED' ? 'text-green-700 font-medium' : 'text-gray-700 dark:text-gray-300'}>
                {STATUS_LABEL[lead.contract.status] ?? lead.contract.status}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={handleDownload}>
                <Download size={14} /> Baixar PDF
              </Button>
              {lead.contract.status === 'DRAFT' && (
                <Button size="sm" onClick={handleSend} loading={loading}>
                  <Send size={14} /> Enviar p/ assinatura
                </Button>
              )}
              {(lead.contract.status === 'DRAFT' || lead.contract.status === 'SENT') && (
                <Button variant="secondary" size="sm" onClick={handleMarkSigned} loading={markingSigned}>
                  <CheckCircle2 size={14} /> Marcar como assinado
                </Button>
              )}
              {lead.contract.signUrl && lead.contract.status === 'SENT' && (
                <a
                  href={lead.contract.signUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-orange-600 hover:text-orange-700 self-center"
                >
                  Ver link de assinatura
                </a>
              )}
            </div>
            {lead.contract.status !== 'SIGNED' && (
              <p className="text-xs text-gray-400">
                O card avança para Configuração automaticamente assim que o contrato for assinado.
              </p>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}

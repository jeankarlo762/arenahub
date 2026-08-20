import { useDraggable } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Pencil, Archive, Phone, Calendar, FileText, ExternalLink, Copy } from 'lucide-react'
import { cn } from '../../../utils/cn'
import { PipelineLead, PipelineStage } from '../../../types/pipeline'

function copyPhone(phone: string) {
  navigator.clipboard.writeText(phone)
    .then(() => toast.success('Telefone copiado'))
    .catch(() => toast.error('Não foi possível copiar'))
}

const ACTION_LABEL: Partial<Record<PipelineStage, string>> = {
  CADASTRO: 'Enviar contrato',
  CONTRATO: 'Ir para Configuração',
  PRONTO: 'Agendar entrega',
  ENTREGA: 'Marcar como entregue',
  ENTREGA_RECENTE: 'Marcar como ativo',
}

const NEXT_STAGE: Partial<Record<PipelineStage, PipelineStage>> = {
  CADASTRO: 'CONTRATO',
  CONTRATO: 'CONFIGURACAO',
  PRONTO: 'ENTREGA',
  ENTREGA: 'ENTREGA_RECENTE',
  ENTREGA_RECENTE: 'ATIVO',
}

const CONTRACT_STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Rascunho', SENT: 'Aguardando assinatura', SIGNED: 'Assinado', CANCELLED: 'Cancelado',
}

const FOLLOWUP_MILESTONES: { day: 3 | 7 | 10 | 15; field: keyof PipelineLead }[] = [
  { day: 3, field: 'followUp3At' },
  { day: 7, field: 'followUp7At' },
  { day: 10, field: 'followUp10At' },
  { day: 15, field: 'followUp15At' },
]

export function LeadCard({ lead, color, onAdvance, onEdit, onArchive, onToggleFollowUp, onOpenDetail }: {
  lead: PipelineLead
  color?: string
  onAdvance: (lead: PipelineLead, target: PipelineStage) => void
  onEdit: (lead: PipelineLead) => void
  onArchive: (lead: PipelineLead) => void
  onToggleFollowUp: (lead: PipelineLead, milestone: 3 | 7 | 10 | 15, done: boolean) => void
  onOpenDetail: (lead: PipelineLead) => void
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: lead.id })
  const dragStyle = transform ? { transform: CSS.Translate.toString(transform) } : undefined
  const nextStage = NEXT_STAGE[lead.stage]
  const actionLabel = ACTION_LABEL[lead.stage]

  return (
    <div
      ref={setNodeRef}
      onClick={() => onOpenDetail(lead)}
      className={cn(
        'bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 border-l-[3px] p-3 shadow-sm cursor-pointer',
        'flex flex-col gap-2 touch-none min-w-[260px] w-[260px] shrink-0 hover:shadow-md transition-shadow',
        isDragging && 'opacity-50 z-50 shadow-lg',
      )}
      style={{ ...dragStyle, borderLeftColor: color ?? '#ef4444' }}
    >
      <div className="flex items-start justify-between gap-2" {...listeners} {...attributes}>
        <div className="min-w-0 cursor-grab active:cursor-grabbing">
          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">{lead.arenaName}</p>
          <p className="text-xs text-gray-500 truncate">{lead.contactName}</p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 text-xs text-gray-500">
        <Phone size={12} className="shrink-0" />
        <span className="truncate flex-1">{lead.phone}</span>
        <button
          onClick={(e) => { e.stopPropagation(); copyPhone(lead.phone) }}
          className="shrink-0 p-0.5 rounded text-gray-400 hover:text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-900/20 transition-colors"
          title="Copiar telefone"
        >
          <Copy size={11} />
        </button>
      </div>

      {lead.stage === 'CONTRATO' && lead.contract && (
        <div className="flex items-center gap-1.5 text-xs">
          <FileText size={12} className="shrink-0 text-gray-400" />
          <span className={cn(
            'font-medium',
            lead.contract.status === 'SIGNED' ? 'text-green-600' : 'text-amber-600',
          )}>
            {CONTRACT_STATUS_LABEL[lead.contract.status] ?? lead.contract.status}
          </span>
        </div>
      )}

      {lead.stage === 'ENTREGA' && lead.scheduledDeliveryAt && (
        <div className="flex items-center gap-1.5 text-xs text-gray-600">
          <Calendar size={12} className="shrink-0" />
          <span>{new Date(lead.scheduledDeliveryAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span>
        </div>
      )}

      {lead.stage === 'ENTREGA_RECENTE' && (
        <div className="flex items-center gap-2 flex-wrap">
          {FOLLOWUP_MILESTONES.map(({ day, field }) => {
            const done = Boolean(lead[field])
            return (
              <button
                key={day}
                onClick={(e) => { e.stopPropagation(); onToggleFollowUp(lead, day, !done) }}
                className={cn(
                  'text-[10px] font-semibold px-2 py-1 rounded-full transition-colors',
                  done ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500 hover:bg-gray-200',
                )}
                title={done ? `Follow-up de ${day} dias feito` : `Marcar follow-up de ${day} dias`}
              >
                {day}d
              </button>
            )
          })}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 pt-1 border-t border-gray-100 dark:border-gray-700 mt-1">
        <div className="flex items-center gap-1">
          <button onClick={(e) => { e.stopPropagation(); onEdit(lead) }} className="p-1 rounded text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700" title="Editar">
            <Pencil size={13} />
          </button>
          <button onClick={(e) => { e.stopPropagation(); onArchive(lead) }} className="p-1 rounded text-gray-400 hover:text-red-600 hover:bg-gray-100 dark:hover:bg-gray-700" title="Arquivar">
            <Archive size={13} />
          </button>
        </div>

        {lead.stage === 'CONFIGURACAO' ? (
          <Link
            to={`/superadmin/pipeline/${lead.id}/configurar`}
            onClick={(e) => e.stopPropagation()}
            className="text-xs font-medium text-orange-600 hover:text-orange-700 inline-flex items-center gap-1"
          >
            Abrir briefing <ExternalLink size={11} />
          </Link>
        ) : actionLabel && nextStage ? (
          <button
            onClick={(e) => { e.stopPropagation(); onAdvance(lead, nextStage) }}
            className="text-xs font-medium text-orange-600 hover:text-orange-700"
          >
            {actionLabel}
          </button>
        ) : null}
      </div>
    </div>
  )
}

import { DndContext, useDroppable, DragEndEvent, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { cn } from '../../../utils/cn'
import { PIPELINE_STAGES, STAGE_LABELS, PipelineLead, PipelineStage } from '../../../types/pipeline'
import { LeadCard } from './LeadCard'

// Uma etapa por linha (em vez de coluna) — cada linha tem uma raia horizontal
// de cards com scroll próprio, e as linhas ficam empilhadas na vertical,
// separadas por uma divisória. A classe `scroll-x` (index.css) dá o
// scrollbar fino e colorido já usado no resto do painel.
function StageRow({ stage, leads, children }: { stage: PipelineStage; leads: PipelineLead[]; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage })
  return (
    <div className="flex flex-col sm:flex-row gap-3 py-4 border-b border-gray-200 dark:border-gray-700 last:border-0 first:pt-0">
      <div className="flex sm:flex-col items-center sm:items-start justify-between sm:justify-start gap-1.5 sm:w-36 shrink-0">
        <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-200">{STAGE_LABELS[stage]}</h3>
        <span className="text-xs text-gray-400 bg-gray-100 dark:bg-gray-800 rounded-full px-2 py-0.5">{leads.length}</span>
      </div>
      <div
        ref={setNodeRef}
        className={cn(
          'scroll-x flex-1 flex items-start gap-2 rounded-xl p-2 min-h-[112px] overflow-x-auto border-2 border-dashed transition-colors',
          isOver ? 'border-orange-400 bg-orange-50 dark:bg-orange-900/10' : 'border-transparent bg-gray-50 dark:bg-gray-900/40',
        )}
      >
        {leads.length === 0 ? (
          <p className="text-xs text-gray-400 self-center px-2">Nenhum lead nesta etapa</p>
        ) : children}
      </div>
    </div>
  )
}

export function PipelineBoard({ leads, onAdvance, onEdit, onArchive, onToggleFollowUp }: {
  leads: PipelineLead[]
  onAdvance: (lead: PipelineLead, target: PipelineStage) => void
  onEdit: (lead: PipelineLead) => void
  onArchive: (lead: PipelineLead) => void
  onToggleFollowUp: (lead: PipelineLead, milestone: 3 | 7 | 10 | 15, done: boolean) => void
}) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over) return
    const targetStage = over.id as PipelineStage
    const lead = leads.find((l) => l.id === active.id)
    if (!lead || lead.stage === targetStage) return
    onAdvance(lead, targetStage)
  }

  return (
    <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
      <div className="flex flex-col">
        {PIPELINE_STAGES.map((stage) => {
          const stageLeads = leads.filter((l) => l.stage === stage)
          return (
            <StageRow key={stage} stage={stage} leads={stageLeads}>
              {stageLeads.map((lead) => (
                <LeadCard
                  key={lead.id}
                  lead={lead}
                  onAdvance={onAdvance}
                  onEdit={onEdit}
                  onArchive={onArchive}
                  onToggleFollowUp={onToggleFollowUp}
                />
              ))}
            </StageRow>
          )
        })}
      </div>
    </DndContext>
  )
}

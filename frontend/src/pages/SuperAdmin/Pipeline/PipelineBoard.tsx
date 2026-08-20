import { DndContext, useDroppable, DragEndEvent, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { cn } from '../../../utils/cn'
import { PIPELINE_STAGES, STAGE_LABELS, PipelineLead, PipelineStage } from '../../../types/pipeline'
import { LeadCard } from './LeadCard'

function Column({ stage, leads, children }: { stage: PipelineStage; leads: PipelineLead[]; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage })
  return (
    <div className="flex flex-col min-w-[260px] w-[260px] shrink-0">
      <div className="flex items-center justify-between px-1 pb-2">
        <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-200">{STAGE_LABELS[stage]}</h3>
        <span className="text-xs text-gray-400 bg-gray-100 dark:bg-gray-800 rounded-full px-2 py-0.5">{leads.length}</span>
      </div>
      <div
        ref={setNodeRef}
        className={cn(
          'flex-1 flex flex-col gap-2 rounded-xl p-2 min-h-[200px] bg-gray-50 dark:bg-gray-900/40 border-2 border-dashed transition-colors',
          isOver ? 'border-orange-400 bg-orange-50 dark:bg-orange-900/10' : 'border-transparent',
        )}
      >
        {children}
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
      <div className="flex gap-3 overflow-x-auto pb-4">
        {PIPELINE_STAGES.map((stage) => {
          const stageLeads = leads.filter((l) => l.stage === stage)
          return (
            <Column key={stage} stage={stage} leads={stageLeads}>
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
            </Column>
          )
        })}
      </div>
    </DndContext>
  )
}

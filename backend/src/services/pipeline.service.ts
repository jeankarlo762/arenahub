import { prisma, Db } from '../config/database'
import { CreateLeadInput, UpdateLeadInput, PipelineStage } from '../schemas/pipeline.schema'
import { isKnownStage } from './pipeline-stage-config.service'

const FOLLOWUP_FIELD: Record<number, 'followUp3At' | 'followUp7At' | 'followUp10At' | 'followUp15At'> = {
  3: 'followUp3At',
  7: 'followUp7At',
  10: 'followUp10At',
  15: 'followUp15At',
}

// Todo update de PipelineLead precisa incluir isso — sem, o frontend perde
// contract/tenant do lead na resposta (fica achando que nao ha contrato
// vinculado ate a proxima leitura completa via getLead/listLeads).
const LEAD_RELATIONS_INCLUDE = {
  contract: { select: { id: true, status: true, signUrl: true } },
  tenant: { select: { id: true, name: true, active: true } },
} as const

export async function listLeads(includeArchived = false) {
  return prisma.pipelineLead.findMany({
    where: includeArchived ? {} : { archived: false },
    include: LEAD_RELATIONS_INCLUDE,
    orderBy: { createdAt: 'desc' },
  })
}

export async function getLead(id: string) {
  const lead = await prisma.pipelineLead.findUnique({
    where: { id },
    include: LEAD_RELATIONS_INCLUDE,
  })
  if (!lead) throw Object.assign(new Error('Lead não encontrado'), { statusCode: 404 })
  return lead
}

export async function createLead(input: CreateLeadInput, createdBy?: string) {
  return prisma.pipelineLead.create({ data: { ...input, createdBy }, include: LEAD_RELATIONS_INCLUDE })
}

export async function updateLead(id: string, input: UpdateLeadInput) {
  await getLead(id)
  return prisma.pipelineLead.update({ where: { id }, data: input, include: LEAD_RELATIONS_INCLUDE })
}

export async function archiveLead(id: string, archived: boolean) {
  await getLead(id)
  return prisma.pipelineLead.update({ where: { id }, data: { archived }, include: LEAD_RELATIONS_INCLUDE })
}

export async function deleteLead(id: string) {
  const lead = await getLead(id)
  if (lead.contractId || lead.tenantId) {
    throw Object.assign(new Error('Lead já vinculado a contrato/arena — arquive em vez de excluir'), { statusCode: 409 })
  }
  await prisma.pipelineLead.delete({ where: { id } })
}

/**
 * Valida se um lead pode ir para `target`. Não recebe `Response` — lança um
 * erro com `statusCode` (capturado pelo errorHandler global) quando a
 * transição não é permitida, pra ser chamada tanto pelo PATCH de etapa quanto
 * (indiretamente, já satisfeita) pelo fim do provisionamento.
 */
function assertStageTransition(
  lead: { tenantId: string | null; contractId: string | null; contract: { status: string } | null },
  target: string,
) {
  if (target === 'CONTRATO' && !lead.contractId) {
    throw Object.assign(new Error('Vincule um contrato ao lead antes de avançar para Contrato'), { statusCode: 400 })
  }
  if (target === 'CONFIGURACAO' && lead.contract?.status !== 'SIGNED') {
    throw Object.assign(new Error('O contrato precisa estar assinado antes de ir para Configuração'), { statusCode: 400 })
  }
  if ((target === 'PRONTO' || target === 'ENTREGA' || target === 'ENTREGA_RECENTE' || target === 'ATIVO') && !lead.tenantId) {
    throw Object.assign(new Error('Configure a arena (etapa Configuração) antes de avançar'), { statusCode: 400 })
  }
}

export async function changeStage(id: string, stage: string) {
  const lead = await getLead(id)
  if (!(await isKnownStage(stage))) {
    throw Object.assign(new Error('Etapa inválida'), { statusCode: 400 })
  }
  assertStageTransition(lead, stage)
  return prisma.pipelineLead.update({
    where: { id },
    data: { stage, stageChangedAt: new Date() },
    include: LEAD_RELATIONS_INCLUDE,
  })
}

// Vincula um contrato (criado via /superadmin/contracts) ao lead. Só empurra
// a etapa pra CONTRATO na primeira vez — reeditar o contrato depois não deve
// mover um lead que já avançou mais.
export async function linkContract(id: string, contractId: string, client: Db = prisma) {
  const lead = await getLead(id)
  const data: { contractId: string; stage?: PipelineStage; stageChangedAt?: Date } = { contractId }
  if (lead.stage === 'CADASTRO') {
    data.stage = 'CONTRATO'
    data.stageChangedAt = new Date()
  }
  return client.pipelineLead.update({ where: { id }, data, include: LEAD_RELATIONS_INCLUDE })
}

export async function scheduleDelivery(id: string, scheduledDeliveryAt: Date) {
  const lead = await getLead(id)
  if (!lead.tenantId) throw Object.assign(new Error('Configure a arena antes de agendar a entrega'), { statusCode: 400 })
  const data: { scheduledDeliveryAt: Date; stage?: PipelineStage; stageChangedAt?: Date } = { scheduledDeliveryAt }
  if (lead.stage === 'CONFIGURACAO' || lead.stage === 'PRONTO') {
    data.stage = 'ENTREGA'
    data.stageChangedAt = new Date()
  }
  return prisma.pipelineLead.update({ where: { id }, data, include: LEAD_RELATIONS_INCLUDE })
}

export async function markDelivered(id: string) {
  const lead = await getLead(id)
  if (!lead.tenantId) throw Object.assign(new Error('Configure a arena antes de marcar como entregue'), { statusCode: 400 })
  return prisma.pipelineLead.update({
    where: { id },
    data: { deliveredAt: lead.deliveredAt ?? new Date(), stage: 'ENTREGA_RECENTE', stageChangedAt: new Date() },
    include: LEAD_RELATIONS_INCLUDE,
  })
}

export async function toggleFollowUp(id: string, milestone: 3 | 7 | 10 | 15, done: boolean) {
  const lead = await getLead(id)
  if (!lead.deliveredAt) throw Object.assign(new Error('Cliente ainda não foi entregue'), { statusCode: 400 })
  const field = FOLLOWUP_FIELD[milestone]
  return prisma.pipelineLead.update({ where: { id }, data: { [field]: done ? new Date() : null }, include: LEAD_RELATIONS_INCLUDE })
}

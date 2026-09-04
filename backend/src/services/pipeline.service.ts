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
  briefingResponses: { select: { type: true } },
} as const

export async function listLeads(includeArchived = false) {
  return prisma.pipelineLead.findMany({
    where: includeArchived ? {} : { archived: false },
    include: LEAD_RELATIONS_INCLUDE,
    orderBy: { createdAt: 'desc' },
  })
}

// Entregas agendadas num intervalo — alimenta o calendário interno de
// entregas do superadmin.
export async function listScheduledDeliveries(from: Date, to: Date) {
  return prisma.pipelineLead.findMany({
    where: { scheduledDeliveryAt: { gte: from, lte: to }, archived: false },
    select: {
      id: true, arenaName: true, ownerName: true, scheduledDeliveryAt: true, deliveryMeetLink: true, stage: true,
    },
    orderBy: { scheduledDeliveryAt: 'asc' },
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

function badRequest(message: string) {
  return Object.assign(new Error(message), { statusCode: 400 })
}

/**
 * Valida se um lead pode ir para `target`. Não recebe `Response` — lança um
 * erro com `statusCode` (capturado pelo errorHandler global) quando a
 * transição não é permitida, pra ser chamada tanto pelo PATCH de etapa quanto
 * pelas automações (criação de tenant, assinatura de contrato, provisionamento).
 *
 * Sequência: Cadastro -> Contrato -> Ficha técnica -> Configuração ->
 * Validação -> Pronto para entrega -> Entregas recentes.
 */
async function assertStageTransition(
  lead: { id: string; tenantId: string | null; contract: { status: string } | null; validatedAt: Date | null },
  target: string,
) {
  if (target === 'CONTRATO' && !lead.tenantId) {
    throw badRequest('Crie a arena (etapa Cadastro) antes de avançar para Contrato')
  }
  if (target === 'FICHA_TECNICA' && lead.contract?.status !== 'SIGNED') {
    throw badRequest('O contrato precisa estar assinado antes de avançar para Ficha técnica')
  }
  // Não exige BriefingResponse TECNICO aqui de propósito: a tela manual de
  // Configuração continua sendo um caminho de apoio válido pra leads sem
  // briefing preenchido. Quem exige a ficha técnica preenchida é o próprio
  // botão "Auto configuração" (buildProvisionInputFromBriefing).
  if (target === 'CONFIGURACAO' && !lead.tenantId) {
    throw badRequest('Crie a arena antes de avançar')
  }
  if (target === 'VALIDACAO') {
    if (!lead.tenantId) throw badRequest('Crie a arena antes de avançar')
    const provisioned = await prisma.court.count({ where: { tenantId: lead.tenantId } })
    if (provisioned === 0) throw badRequest('Rode a Auto configuração antes de avançar para Validação')
  }
  if (target === 'PRONTO_ENTREGA') {
    if (!lead.tenantId) throw badRequest('Crie a arena antes de avançar')
    if (!lead.validatedAt) throw badRequest('Marque a validação como concluída antes de avançar')
  }
  if (target === 'ENTREGA_RECENTE' && !lead.tenantId) {
    throw badRequest('Crie a arena antes de avançar')
  }
}

export async function changeStage(id: string, stage: string) {
  const lead = await getLead(id)
  if (!(await isKnownStage(stage))) {
    throw Object.assign(new Error('Etapa inválida'), { statusCode: 400 })
  }
  await assertStageTransition(lead, stage)
  return prisma.pipelineLead.update({
    where: { id },
    data: { stage, stageChangedAt: new Date() },
    include: LEAD_RELATIONS_INCLUDE,
  })
}

// Vincula um contrato (criado via /superadmin/contracts) ao lead. Só empurra
// a etapa pra CONTRATO na primeira vez — reeditar o contrato depois não deve
// mover um lead que já avançou mais. Normalmente o lead já chega em CONTRATO
// sozinho (tenant criado ao enviar o briefing de Cadastro); isso fica como
// caminho de apoio pra leads geridos manualmente, sem briefing.
export async function linkContract(id: string, contractId: string, client: Db = prisma) {
  const lead = await getLead(id)
  const data: { contractId: string; stage?: PipelineStage; stageChangedAt?: Date } = { contractId }
  if (lead.stage === 'CADASTRO') {
    data.stage = 'CONTRATO'
    data.stageChangedAt = new Date()
  }
  return client.pipelineLead.update({ where: { id }, data, include: LEAD_RELATIONS_INCLUDE })
}

// Marca a ficha técnica como enviada ao cliente — ação manual (não há envio
// automático de mensagem), usada pra derivar o sub-status "enviado" no card.
export async function markBriefingSent(id: string) {
  const lead = await getLead(id)
  return prisma.pipelineLead.update({
    where: { id },
    data: { technicalBriefingSentAt: lead.technicalBriefingSentAt ?? new Date() },
    include: LEAD_RELATIONS_INCLUDE,
  })
}

// Superadmin confere que o que foi provisionado bate com a ficha técnica e
// marca como validado — avança pra Pronto para entrega.
export async function markValidated(id: string) {
  const lead = await getLead(id)
  if (!lead.tenantId) throw badRequest('Configure a arena antes de validar')
  const data: { validatedAt: Date; stage?: PipelineStage; stageChangedAt?: Date } = {
    validatedAt: lead.validatedAt ?? new Date(),
  }
  if (lead.stage === 'VALIDACAO' || lead.stage === 'CONFIGURACAO') {
    data.stage = 'PRONTO_ENTREGA'
    data.stageChangedAt = new Date()
  }
  return prisma.pipelineLead.update({ where: { id }, data, include: LEAD_RELATIONS_INCLUDE })
}

// Agenda (ou reagenda) a entrega — a etapa já é Pronto para entrega nesse
// ponto (chegou aqui via markValidated); o sub-status "agendada" vs
// "pendente" é só derivado de scheduledDeliveryAt estar preenchido, sem
// precisar trocar de etapa aqui.
export async function scheduleDelivery(id: string, scheduledDeliveryAt: Date, deliveryMeetLink?: string) {
  const lead = await getLead(id)
  if (!lead.tenantId) throw badRequest('Configure a arena antes de agendar a entrega')
  return prisma.pipelineLead.update({
    where: { id },
    data: { scheduledDeliveryAt, ...(deliveryMeetLink !== undefined ? { deliveryMeetLink } : {}) },
    include: LEAD_RELATIONS_INCLUDE,
  })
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

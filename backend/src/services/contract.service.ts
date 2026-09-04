import { prisma, Db } from '../config/database'
import { generateContractPdf, ContractPdfInput } from './contract-pdf.service'
import { createDocument, parseWebhook } from './zapsign.service'
import * as pipelineService from './pipeline.service'

export interface ContractInput {
  clientName: string
  clientDocument?: string | null
  clientEmail?: string | null
  clientPhone?: string | null
  clientAddress?: string | null
  title?: string
  serviceObject?: string | null
  monthlyValue?: number
  paymentDay?: number | null
  startDate?: string | null
  durationMonths?: number | null
  bodyText?: string | null
  notes?: string | null
}

export async function listContracts(filters: { status?: string; search?: string }) {
  const where: Record<string, unknown> = {}
  if (filters.status) where.status = filters.status
  if (filters.search) {
    where.OR = [
      { clientName: { contains: filters.search } },
      { clientDocument: { contains: filters.search } },
      { clientEmail: { contains: filters.search } },
    ]
  }
  return prisma.contract.findMany({ where, orderBy: { createdAt: 'desc' } })
}

export async function getContract(id: string) {
  const c = await prisma.contract.findUnique({ where: { id } })
  if (!c) throw Object.assign(new Error('Contrato não encontrado'), { statusCode: 404 })
  return c
}

export async function createContract(input: ContractInput, createdBy?: string, client: Db = prisma) {
  return client.contract.create({
    data: {
      clientName: input.clientName,
      clientDocument: input.clientDocument ?? null,
      clientEmail: input.clientEmail ?? null,
      clientPhone: input.clientPhone ?? null,
      clientAddress: input.clientAddress ?? null,
      title: input.title || 'Contrato de Prestação de Serviço',
      serviceObject: input.serviceObject ?? null,
      monthlyValue: input.monthlyValue ?? 0,
      paymentDay: input.paymentDay ?? null,
      startDate: input.startDate ? new Date(input.startDate + 'T00:00:00') : null,
      durationMonths: input.durationMonths ?? null,
      bodyText: input.bodyText ?? null,
      notes: input.notes ?? null,
      createdBy: createdBy ?? null,
    },
  })
}

export async function updateContract(id: string, input: Partial<ContractInput>) {
  const existing = await getContract(id)
  // Um contrato já enviado/assinado não deve ter seus termos alterados.
  if (existing.status !== 'DRAFT') {
    throw Object.assign(
      new Error('Só é possível editar contratos em rascunho. Cancele ou crie um novo.'),
      { statusCode: 409 },
    )
  }
  return prisma.contract.update({
    where: { id },
    data: {
      ...(input.clientName !== undefined && { clientName: input.clientName }),
      ...(input.clientDocument !== undefined && { clientDocument: input.clientDocument }),
      ...(input.clientEmail !== undefined && { clientEmail: input.clientEmail }),
      ...(input.clientPhone !== undefined && { clientPhone: input.clientPhone }),
      ...(input.clientAddress !== undefined && { clientAddress: input.clientAddress }),
      ...(input.title !== undefined && { title: input.title }),
      ...(input.serviceObject !== undefined && { serviceObject: input.serviceObject }),
      ...(input.monthlyValue !== undefined && { monthlyValue: input.monthlyValue }),
      ...(input.paymentDay !== undefined && { paymentDay: input.paymentDay }),
      ...(input.startDate !== undefined && { startDate: input.startDate ? new Date(input.startDate + 'T00:00:00') : null }),
      ...(input.durationMonths !== undefined && { durationMonths: input.durationMonths }),
      ...(input.bodyText !== undefined && { bodyText: input.bodyText }),
      ...(input.notes !== undefined && { notes: input.notes }),
    },
  })
}

export async function deleteContract(id: string) {
  const existing = await getContract(id)
  // Documento legal enviado/assinado não pode ser apagado — só cancelar.
  if (existing.status !== 'DRAFT') {
    throw Object.assign(
      new Error('Contrato enviado/assinado não pode ser excluído — cancele-o em vez disso'),
      { statusCode: 409 },
    )
  }
  return prisma.contract.delete({ where: { id } })
}

function toPdfInput(c: Awaited<ReturnType<typeof getContract>>): ContractPdfInput {
  return {
    id: c.id,
    title: c.title,
    clientName: c.clientName,
    clientDocument: c.clientDocument,
    clientEmail: c.clientEmail,
    clientAddress: c.clientAddress,
    serviceObject: c.serviceObject,
    monthlyValue: Number(c.monthlyValue),
    paymentDay: c.paymentDay,
    startDate: c.startDate,
    durationMonths: c.durationMonths,
    bodyText: c.bodyText,
  }
}

// Gera o PDF do contrato (para download/preview).
export async function generatePdf(id: string): Promise<{ buffer: Buffer; filename: string }> {
  const c = await getContract(id)
  const buffer = await generateContractPdf(toPdfInput(c))
  const safeName = c.clientName.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase()
  return { buffer, filename: `contrato-${safeName}-${c.id.slice(-6)}.pdf` }
}

// Gera o PDF e envia para assinatura via ZapSign.
export async function sendForSignature(id: string) {
  const c = await getContract(id)
  if (c.status === 'SIGNED') {
    throw Object.assign(new Error('Contrato já assinado'), { statusCode: 409 })
  }
  if (!c.clientEmail && !c.clientPhone) {
    throw Object.assign(new Error('Informe e-mail ou telefone do cliente para enviar a assinatura'), { statusCode: 400 })
  }

  const buffer = await generateContractPdf(toPdfInput(c))
  const base64 = buffer.toString('base64')

  const { token, signUrl } = await createDocument({
    name: `${c.title} — ${c.clientName}`,
    base64Pdf: base64,
    signerName: c.clientName,
    signerEmail: c.clientEmail,
    signerPhone: c.clientPhone,
    externalId: c.id,
  })

  return prisma.contract.update({
    where: { id },
    data: { status: 'SENT', zapsignToken: token, signUrl },
  })
}

// Depois de um contrato virar SIGNED, avança o lead vinculado de Contrato
// pra Ficha técnica sozinho — se o lead não estiver mais em Contrato (já foi
// movido manualmente, ou não existe vínculo), não faz nada. Best-effort: a
// baixa do contrato não pode falhar por causa disso.
async function advanceLeadAfterSigned(contractId: string) {
  const lead = await prisma.pipelineLead.findUnique({ where: { contractId }, select: { id: true, stage: true } })
  if (!lead || lead.stage !== 'CONTRATO') return
  try {
    await pipelineService.changeStage(lead.id, 'FICHA_TECNICA')
  } catch (err) {
    console.error(`[Pipeline] Falha ao auto-avançar lead ${lead.id} pra Ficha técnica após assinatura:`, err)
  }
}

// Dá baixa manual no contrato (ex.: assinatura física, ou fora do fluxo do
// ZapSign). Mesmo efeito do webhook automático — usado pelo super admin
// quando não dá pra esperar/confiar no retorno do ZapSign.
export async function markSigned(id: string) {
  const c = await getContract(id)
  if (c.status === 'SIGNED') return c
  if (c.status === 'CANCELLED') {
    throw Object.assign(new Error('Contrato cancelado não pode ser marcado como assinado'), { statusCode: 409 })
  }
  const updated = await prisma.contract.update({
    where: { id },
    data: { status: 'SIGNED', signed: true, signedAt: new Date() },
  })
  await advanceLeadAfterSigned(id)
  return updated
}

// Processa o webhook do ZapSign: quando o cliente assina, dá baixa automática.
export async function handleWebhook(payload: unknown) {
  const w = parseWebhook(payload)
  if (!w.isSigned) return { handled: false }

  let contract = w.token
    ? await prisma.contract.findFirst({ where: { zapsignToken: w.token } })
    : null
  if (!contract && w.externalId) {
    contract = await prisma.contract.findFirst({ where: { id: w.externalId } })
  }

  if (!contract) return { handled: false }
  if (contract.signed) return { handled: true }

  await prisma.contract.update({
    where: { id: contract.id },
    data: {
      status: 'SIGNED',
      signed: true,
      signedAt: new Date(),
      ...(w.signedFileUrl ? { signedPdfUrl: w.signedFileUrl } : {}),
    },
  })
  await advanceLeadAfterSigned(contract.id)
  return { handled: true }
}

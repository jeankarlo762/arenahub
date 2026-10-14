import { prisma, Db } from '../config/database'
import { getTenantId } from '../config/tenant-context'
import { randomBytes } from 'crypto'

export const DEFAULT_WHATSAPP_TEMPLATE =
  `✅ *Agendamento confirmado!*\n\n` +
  `Olá, *{nome}*! Seu agendamento foi realizado com sucesso.\n\n` +
  `🏟️ *Arena:* {arena}\n` +
  `🎾 *Quadra:* {quadra}\n` +
  `📅 *Data:* {data}\n` +
  `⏰ *Horário:* {horario}\n` +
  `💰 *Total:* R$ {total}\n\n` +
  `Qualquer dúvida, entre em contato com a arena. Até lá! 👋`

export const DEFAULT_WHATSAPP_REMINDER_TEMPLATE =
  `⏰ *Confirmação de presença*\n\n` +
  `Olá, *{nome}*! Seu horário está chegando:\n\n` +
  `🏟️ *Arena:* {arena}\n` +
  `🎾 *Quadra:* {quadra}\n` +
  `📅 *Data:* {data}\n` +
  `⏰ *Horário:* {horario}\n\n` +
  `Você vai comparecer? Confirme aqui:\n{link}`

export const DEFAULT_WHATSAPP_OWNER_TEMPLATE =
  `🔔 *Novo agendamento!*\n\n` +
  `Uma nova reserva foi feita pelo link de agendamento:\n\n` +
  `👤 *Cliente:* {nome}\n` +
  `🎾 *Quadra:* {quadra}\n` +
  `📅 *Data:* {data}\n` +
  `⏰ *Horário:* {horario}\n` +
  `💰 *Total:* R$ {total}`

// Normaliza quebras de linha para o WhatsApp: converte \r\n/\r e "\n" literal
// (texto colado com a barra escapada) em quebra real, remove espaços no fim
// das linhas e limita a no máximo 1 linha em branco seguida.
export function normalizeWhatsAppText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

// Substitui as variáveis {nome}/{arena}/{quadra}/{data}/{horario}/{total} no template.
export function fillWhatsAppTemplate(
  template: string,
  vars: { nome: string; arena: string; quadra: string; data: string; horario: string; total: string },
): string {
  // Função como replacement evita que "$&", "$1" etc. nos valores sejam interpretados;
  // trim evita espaços dentro do negrito (*nome *), que o WhatsApp não renderiza.
  const v = (s: string) => () => s.trim()
  return normalizeWhatsAppText(
    template
      .replace(/\{nome\}/g, v(vars.nome))
      .replace(/\{arena\}/g, v(vars.arena))
      .replace(/\{quadra\}/g, v(vars.quadra))
      .replace(/\{data\}/g, v(vars.data))
      .replace(/\{horario\}/g, v(vars.horario))
      .replace(/\{total\}/g, v(vars.total)),
  )
}

// Dinheiro não entra aqui: pagamento em espécie não tem taxa de processamento
// (diferente de cartão/PIX/transferência via gateway), então não faz sentido
// configurar uma taxa pra ele — continua sendo um método de pagamento válido
// em reservas/bar/mensalistas (ver o enum 'method' em booking.schema.ts etc.,
// que é independente desta lista).
export const PAYMENT_METHODS = ['CREDIT_CARD', 'DEBIT_CARD', 'PIX', 'TRANSFER'] as const

export async function getPaymentFees() {
  const tenantId = getTenantId()
  const fees = tenantId ? await prisma.paymentFee.findMany({ where: { tenantId } }) : []
  return PAYMENT_METHODS.map((method) => ({
    method,
    feePercent: Number(fees.find((f) => f.method === method)?.feePercent ?? 0),
  }))
}

export async function getBookingSlug() {
  const tenantId = getTenantId()
  if (!tenantId) throw Object.assign(new Error('Arena não identificada'), { statusCode: 403 })
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { bookingSlug: true } })
  return { slug: tenant?.bookingSlug ?? null }
}

export async function setBookingSlug(slug?: string) {
  const tenantId = getTenantId()
  if (!tenantId) throw Object.assign(new Error('Arena não identificada'), { statusCode: 403 })
  const newSlug = slug?.trim() || randomBytes(6).toString('hex')
  try {
    await prisma.tenant.update({ where: { id: tenantId }, data: { bookingSlug: newSlug } })
    return { slug: newSlug }
  } catch (err: unknown) {
    const e = err as { code?: string }
    if (e.code === 'P2002') {
      throw Object.assign(new Error('Este slug já está em uso'), { statusCode: 409 })
    }
    throw err
  }
}

export async function getWhatsAppConfig() {
  const tenantId = getTenantId()
  const b = tenantId
    ? await prisma.tenantBranding.findUnique({
        where: { tenantId },
        select: {
          whatsappTemplate: true,
          whatsappReminderTemplate: true,
          whatsappOwnerTemplate: true,
          whatsappOwnerNumber: true,
        },
      })
    : null
  return {
    confirmation: b?.whatsappTemplate ?? DEFAULT_WHATSAPP_TEMPLATE,
    reminder: b?.whatsappReminderTemplate ?? DEFAULT_WHATSAPP_REMINDER_TEMPLATE,
    owner: b?.whatsappOwnerTemplate ?? DEFAULT_WHATSAPP_OWNER_TEMPLATE,
    ownerNumber: b?.whatsappOwnerNumber ?? '',
  }
}

export async function setWhatsAppConfig(data: {
  confirmation?: string
  reminder?: string
  owner?: string
  ownerNumber?: string
}) {
  const tenantId = getTenantId()
  if (!tenantId) throw Object.assign(new Error('Arena não identificada'), { statusCode: 403 })
  const update: Record<string, string> = {}
  if (data.confirmation !== undefined) update.whatsappTemplate = data.confirmation
  if (data.reminder !== undefined) update.whatsappReminderTemplate = data.reminder
  if (data.owner !== undefined) update.whatsappOwnerTemplate = data.owner
  if (data.ownerNumber !== undefined) update.whatsappOwnerNumber = data.ownerNumber
  await prisma.tenantBranding.upsert({
    where: { tenantId },
    create: { tenantId, ...update },
    update,
  })
  return getWhatsAppConfig()
}

export async function upsertPaymentFee(method: string, feePercent: number, client: Db = prisma) {
  if (!(PAYMENT_METHODS as readonly string[]).includes(method)) {
    throw Object.assign(new Error('Método inválido'), { statusCode: 400 })
  }
  const tenantId = getTenantId()
  if (!tenantId) {
    throw Object.assign(new Error('Arena não identificada'), { statusCode: 403 })
  }
  return client.paymentFee.upsert({
    where: { tenantId_method: { tenantId, method } },
    create: { tenantId, method, feePercent },
    update: { feePercent },
  })
}

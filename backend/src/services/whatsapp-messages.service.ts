import { logger } from '../shared/config/logger'
import { prisma } from '../shared/config/database'
import { env } from '../shared/config/env'
import { sendMessage as sendWhatsApp } from './whatsapp.service'
import { DEFAULT_WHATSAPP_REMINDER_TEMPLATE } from './settings.service'
import { getFeatureFlags } from './feature-flags.service'
import { createSystemAlert } from './system-alert.service'
import { formatMoneyNumber } from '../shared/lib/money'

// Mensagens automáticas de WhatsApp (Configurações > Mensagens).
//
// A arena cria quantas mensagens quiser; cada uma tem um GATILHO (o evento que
// dispara o envio), um DESTINATÁRIO (o cliente do evento ou o número do dono)
// e o TEXTO com variáveis entre chaves, trocadas pelos dados reais no envio.

export type WhatsAppTrigger =
  | 'BOOKING_CREATED_PUBLIC'
  | 'BOOKING_CREATED_PANEL'
  | 'BOOKING_REMINDER'
  | 'BOOKING_CANCELLED'
  | 'ROTATING_SIGNUP'
  | 'TOURNAMENT_SIGNUP'

export type WhatsAppRecipient = 'CLIENT' | 'OWNER'

interface VarDef { key: string; desc: string; sample: string }

const BASE_VARS: VarDef[] = [
  { key: 'nome', desc: 'Nome do cliente', sample: 'João Silva' },
  { key: 'telefone', desc: 'WhatsApp do cliente', sample: '(11) 99999-9999' },
  { key: 'arena', desc: 'Nome da arena', sample: 'Arena Exemplo' },
  { key: 'quadra', desc: 'Quadra', sample: 'Quadra 1' },
  { key: 'data', desc: 'Data (DD/MM/AAAA)', sample: '25/10/2026' },
  { key: 'horario', desc: 'Horário (HH:MM às HH:MM)', sample: '19:00 às 20:00' },
  { key: 'total', desc: 'Valor total (ex: 100,00)', sample: '100,00' },
]

const AGENDAMENTOS_VAR: VarDef = {
  key: 'agendamentos',
  desc: 'Lista dos horários reservados (um por linha)',
  sample: '🎾 *Quadra 1* — 📅 25/10/2026 — ⏰ 19:00 às 20:00 — R$ 100,00',
}

export const WHATSAPP_TRIGGERS: Record<WhatsAppTrigger, {
  label: string
  description: string
  vars: VarDef[]
  offset?: boolean
}> = {
  BOOKING_CREATED_PUBLIC: {
    label: 'Novo agendamento pelo link público',
    description: 'Quando o cliente reserva pelo link de agendamento. Vários horários reservados juntos vão numa mensagem só.',
    vars: [...BASE_VARS, AGENDAMENTOS_VAR],
  },
  BOOKING_CREATED_PANEL: {
    label: 'Novo agendamento pelo painel',
    description: 'Quando alguém da arena cria o agendamento pela agenda.',
    vars: [...BASE_VARS, AGENDAMENTOS_VAR],
  },
  BOOKING_REMINDER: {
    label: 'Lembrete antes do horário',
    description: 'Enviada um tempo antes do horário agendado (mensalistas e rotativo não recebem).',
    vars: [
      ...BASE_VARS,
      { key: 'link', desc: 'Link para o cliente confirmar presença ou avisar que não vai', sample: 'https://arenahub.app/confirmar/abc123' },
    ],
    offset: true,
  },
  BOOKING_CANCELLED: {
    label: 'Agendamento cancelado',
    description: 'Quando um agendamento é cancelado na agenda.',
    vars: BASE_VARS,
  },
  ROTATING_SIGNUP: {
    label: 'Inscrição no rotativo',
    description: 'Quando alguém se inscreve numa sessão rotativa pelo link público.',
    vars: [
      ...BASE_VARS,
      { key: 'pessoas', desc: 'Quantidade de vagas da inscrição', sample: '3' },
      { key: 'valor_pessoa', desc: 'Valor por pessoa (ex: 20,00)', sample: '20,00' },
      { key: 'amigos', desc: 'Nomes dos amigos inscritos junto', sample: 'Pedro, Ana' },
    ],
  },
  TOURNAMENT_SIGNUP: {
    label: 'Inscrição em torneio',
    description: 'Quando alguém se inscreve num torneio pelo link de inscrição.',
    vars: [
      { key: 'nome', desc: 'Nome de quem inscreveu', sample: 'João Silva' },
      { key: 'telefone', desc: 'WhatsApp de quem inscreveu', sample: '(11) 99999-9999' },
      { key: 'arena', desc: 'Nome da arena', sample: 'Arena Exemplo' },
      { key: 'torneio', desc: 'Nome do torneio', sample: 'Torneio de Verão' },
      { key: 'data', desc: 'Data de início do torneio', sample: '15/11/2026' },
      { key: 'equipe', desc: 'Nome da equipe/dupla/participante', sample: 'João / Pedro' },
      { key: 'jogadores', desc: 'Jogadores inscritos', sample: 'João, Pedro' },
      { key: 'total', desc: 'Valor da inscrição a pagar na arena (ex: 80,00)', sample: '80,00' },
      { key: 'desconto', desc: 'Desconto do cupom (ex: 20,00)', sample: '20,00' },
    ],
  },
}

export const TRIGGER_KEYS = Object.keys(WHATSAPP_TRIGGERS) as WhatsAppTrigger[]

// Troca {variavel} pelo valor. Variável desconhecida fica como está, pra o
// dono perceber o erro de digitação na mensagem recebida.
export function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{([a-z_]+)\}/g, (match, key: string) => (key in vars ? vars[key] : match))
}

// Lembrete: manda quando faltam no máximo `offset` minutos para o início, e
// não mais que 15 min depois disso (o agendador roda a cada 5 min; se a
// reserva foi feita já dentro da antecedência, não manda atrasado).
export const REMINDER_CATCH_UP_MINUTES = 15
export function isReminderDue(minutesUntilStart: number, offsetMinutes: number): boolean {
  return minutesUntilStart <= offsetMinutes && minutesUntilStart > offsetMinutes - REMINDER_CATCH_UP_MINUTES && minutesUntilStart > 0
}

// Valor sem o "R$" (os modelos já trazem): 1.234,56.
export function money(v: number): string {
  return formatMoneyNumber(v)
}

function dateBR(date: Date): string {
  const [y, m, d] = date.toISOString().slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

export interface BookingLike {
  customerName: string
  customerPhone: string
  date: Date
  startTime: string
  endTime: string
  totalPrice: number
  courtName: string
  premium?: boolean
}

// Variáveis de um ou mais agendamentos do mesmo cliente.
export function bookingVars(arena: string, items: BookingLike[]): Record<string, string> {
  const first = items[0]
  const uniq = (xs: string[]) => [...new Set(xs)].join(', ')
  const total = items.reduce((s, i) => s + i.totalPrice, 0)
  return {
    nome: first.customerName,
    telefone: first.customerPhone,
    arena,
    quadra: uniq(items.map((i) => i.courtName)),
    data: uniq(items.map((i) => dateBR(i.date))),
    horario: uniq(items.map((i) => `${i.startTime} às ${i.endTime}`)),
    total: money(total),
    agendamentos: items
      .map((i) =>
        `🎾 *${i.courtName}* — 📅 ${dateBR(i.date)} — ⏰ ${i.startTime} às ${i.endTime}` +
        (i.totalPrice > 0 ? ` — R$ ${money(i.totalPrice)}` : '') +
        (i.premium ? ' — ⭐ Horário nobre' : ''),
      )
      .join('\n'),
  }
}

// ── Mensagens iniciais ──────────────────────────────────────────────────

const DEFAULT_CLIENT_BOOKING =
  `✅ *Agendamento confirmado!*\n\n` +
  `Olá, *{nome}*! Seu horário foi confirmado na *{arena}*:\n\n` +
  `{agendamentos}\n\n` +
  `💰 *Total:* R$ {total}\n\n` +
  `Qualquer dúvida, entre em contato com a arena. Até lá! 👋`

const DEFAULT_OWNER_BOOKING =
  `🔔 *Novo agendamento!*\n\n` +
  `👤 *Cliente:* {nome} — {telefone}\n\n` +
  `{agendamentos}`

const DEFAULT_CANCELLED =
  `❌ *Agendamento cancelado*\n\n` +
  `Olá, *{nome}*. Seu horário na *{arena}* foi cancelado:\n\n` +
  `🎾 *Quadra:* {quadra}\n` +
  `📅 *Data:* {data}\n` +
  `⏰ *Horário:* {horario}\n\n` +
  `Qualquer dúvida, fale com a arena.`

const DEFAULT_ROTATING_CLIENT =
  `✅ *Inscrição confirmada!*\n\n` +
  `Olá, *{nome}*! Sua vaga no rotativo da *{arena}* está garantida:\n\n` +
  `🎾 *Quadra:* {quadra}\n` +
  `📅 *Data:* {data}\n` +
  `⏰ *Horário:* {horario}\n` +
  `👥 *Vagas:* {pessoas}\n` +
  `💰 *Total:* R$ {total} (R$ {valor_pessoa} por pessoa, pago na arena)\n\n` +
  `Até lá! 👋`

const DEFAULT_ROTATING_OWNER =
  `🔔 *Nova inscrição no rotativo!*\n\n` +
  `👤 *Cliente:* {nome} — {telefone}\n` +
  `👥 *Vagas:* {pessoas}\n` +
  `🎾 *Quadra:* {quadra}\n` +
  `📅 *Data:* {data}\n` +
  `⏰ *Horário:* {horario}\n` +
  `💰 *Total:* R$ {total}`

const DEFAULT_TOURNAMENT_CLIENT =
  `🏆 *Inscrição confirmada!*\n\n` +
  `Olá, *{nome}*! Sua inscrição no *{torneio}* da *{arena}* está feita:\n\n` +
  `👥 *Inscrição:* {equipe}\n` +
  `📅 *Início:* {data}\n` +
  `💰 *Valor:* R$ {total} (pago na arena)\n\n` +
  `Boa sorte! 👋`

const DEFAULT_TOURNAMENT_OWNER =
  `🏆 *Nova inscrição no torneio!*\n\n` +
  `🏆 *Torneio:* {torneio}\n` +
  `👥 *Inscrição:* {equipe}\n` +
  `🎾 *Jogadores:* {jogadores}\n` +
  `👤 *Contato:* {nome} — {telefone}\n` +
  `💰 *Valor:* R$ {total}`

// Versão atual das mensagens iniciais: 1 = agendamento/lembrete/rotativo,
// 2 = + inscrição em torneio.
const MESSAGES_VERSION = 2

// Cria as mensagens iniciais da arena, aproveitando os textos que ela já
// tinha personalizado nos templates antigos (TenantBranding). Gatilhos novos
// ganham as mensagens padrão uma única vez (pela versão).
export async function ensureDefaultMessages(tenantId: string): Promise<void> {
  const branding = await prisma.tenantBranding.findUnique({ where: { tenantId } })
  if (branding?.whatsappMessagesSeededAt && branding.whatsappMessagesVersion >= MESSAGES_VERSION) return

  const flags = await getFeatureFlags(tenantId)
  let reminder = branding?.whatsappReminderTemplate ?? DEFAULT_WHATSAPP_REMINDER_TEMPLATE
  if (!reminder.includes('{link}')) reminder += '\n\nConfirme sua presença: {link}'

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`wa-messages-seed:${tenantId}`}))`
    const again = await tx.tenantBranding.findUnique({ where: { tenantId }, select: { whatsappMessagesSeededAt: true, whatsappMessagesVersion: true } })
    if (again?.whatsappMessagesSeededAt && again.whatsappMessagesVersion >= MESSAGES_VERSION) return

    type Row = { name: string; trigger: WhatsAppTrigger; recipient: WhatsAppRecipient; template: string; active: boolean; offsetMinutes?: number }
    const v1: Row[] = [
      { name: 'Confirmação para o cliente', trigger: 'BOOKING_CREATED_PUBLIC', recipient: 'CLIENT', template: branding?.whatsappTemplate ?? DEFAULT_CLIENT_BOOKING, active: true },
      { name: 'Aviso de novo agendamento', trigger: 'BOOKING_CREATED_PUBLIC', recipient: 'OWNER', template: branding?.whatsappOwnerTemplate ?? DEFAULT_OWNER_BOOKING, active: true },
      { name: 'Confirmação de presença', trigger: 'BOOKING_REMINDER', recipient: 'CLIENT', template: reminder, active: flags.whatsapp_reminder, offsetMinutes: 60 },
      { name: 'Inscrição no rotativo', trigger: 'ROTATING_SIGNUP', recipient: 'CLIENT', template: DEFAULT_ROTATING_CLIENT, active: true },
      { name: 'Aviso de inscrição no rotativo', trigger: 'ROTATING_SIGNUP', recipient: 'OWNER', template: DEFAULT_ROTATING_OWNER, active: true },
      { name: 'Agendamento cancelado', trigger: 'BOOKING_CANCELLED', recipient: 'CLIENT', template: DEFAULT_CANCELLED, active: false },
      { name: 'Agendamento feito pela arena', trigger: 'BOOKING_CREATED_PANEL', recipient: 'CLIENT', template: DEFAULT_CLIENT_BOOKING, active: false },
    ]
    const v2: Row[] = [
      { name: 'Inscrição no torneio', trigger: 'TOURNAMENT_SIGNUP', recipient: 'CLIENT', template: DEFAULT_TOURNAMENT_CLIENT, active: true },
      { name: 'Aviso de inscrição no torneio', trigger: 'TOURNAMENT_SIGNUP', recipient: 'OWNER', template: DEFAULT_TOURNAMENT_OWNER, active: true },
    ]
    // Arena que já tinha as mensagens antes da versão existir = versão 1.
    const version = again?.whatsappMessagesSeededAt ? Math.max(1, again.whatsappMessagesVersion) : 0
    const rows = [...(version < 1 ? v1 : []), ...(version < 2 ? v2 : [])]
    if (rows.length > 0) await tx.whatsAppMessage.createMany({ data: rows.map((r) => ({ ...r, tenantId })) })
    const seededAt = again?.whatsappMessagesSeededAt ?? new Date()
    await tx.tenantBranding.upsert({
      where: { tenantId },
      create: { tenantId, whatsappMessagesSeededAt: seededAt, whatsappMessagesVersion: MESSAGES_VERSION },
      update: { whatsappMessagesSeededAt: seededAt, whatsappMessagesVersion: MESSAGES_VERSION },
    })
  })
}

// ── CRUD (Configurações > Mensagens) ────────────────────────────────────

export interface WhatsAppMessageInput {
  name: string
  trigger: WhatsAppTrigger
  recipient: WhatsAppRecipient
  template: string
  active: boolean
  offsetMinutes?: number | null
}

function normalize(input: WhatsAppMessageInput) {
  return {
    name: input.name.trim(),
    trigger: input.trigger,
    recipient: input.recipient,
    template: input.template,
    active: input.active,
    offsetMinutes: WHATSAPP_TRIGGERS[input.trigger].offset ? (input.offsetMinutes ?? 60) : null,
  }
}

export async function listMessages(tenantId: string) {
  await ensureDefaultMessages(tenantId)
  const [messages, branding] = await Promise.all([
    prisma.whatsAppMessage.findMany({ where: { tenantId }, orderBy: [{ createdAt: 'asc' }] }),
    prisma.tenantBranding.findUnique({ where: { tenantId }, select: { whatsappOwnerNumber: true } }),
  ])
  return {
    messages,
    ownerNumber: branding?.whatsappOwnerNumber ?? '',
    triggers: TRIGGER_KEYS.map((key) => ({ key, ...WHATSAPP_TRIGGERS[key], offset: !!WHATSAPP_TRIGGERS[key].offset })),
  }
}

export async function createMessage(tenantId: string, input: WhatsAppMessageInput) {
  await ensureDefaultMessages(tenantId)
  return prisma.whatsAppMessage.create({ data: { ...normalize(input), tenantId } })
}

export async function updateMessage(id: string, input: WhatsAppMessageInput) {
  return prisma.whatsAppMessage.update({ where: { id }, data: normalize(input) })
}

export async function deleteMessage(id: string) {
  await prisma.whatsAppMessage.delete({ where: { id } })
}

export async function setOwnerNumber(tenantId: string, ownerNumber: string) {
  const value = ownerNumber.trim() || null
  await prisma.tenantBranding.upsert({
    where: { tenantId },
    create: { tenantId, whatsappOwnerNumber: value },
    update: { whatsappOwnerNumber: value },
  })
  return { ownerNumber: value ?? '' }
}

// ── Disparo ─────────────────────────────────────────────────────────────

async function sendOne(tenantId: string, to: string, text: string, context: string) {
  try {
    await sendWhatsApp(tenantId, to, text)
  } catch (err) {
    logger.error({ err }, `[WhatsApp] Erro ao enviar "${context}"`)
    await createSystemAlert({
      tenantId,
      channel: 'WHATSAPP',
      context,
      recipient: to,
      error: err instanceof Error ? err.message : String(err),
    })
  }
}

// Envia todas as mensagens ativas do gatilho. Nunca lança — quem chama segue
// o fluxo normal mesmo se o WhatsApp falhar (a falha vira alerta).
export async function dispatchWhatsApp(
  tenantId: string,
  trigger: WhatsAppTrigger,
  clientPhone: string | null | undefined,
  vars: Record<string, string>,
): Promise<void> {
  try {
    await ensureDefaultMessages(tenantId)
    const messages = await prisma.whatsAppMessage.findMany({ where: { tenantId, trigger, active: true } })
    if (messages.length === 0) return
    const ownerNumber = messages.some((m) => m.recipient === 'OWNER')
      ? (await prisma.tenantBranding.findUnique({ where: { tenantId }, select: { whatsappOwnerNumber: true } }))?.whatsappOwnerNumber
      : null
    for (const m of messages) {
      const to = m.recipient === 'OWNER' ? ownerNumber : clientPhone
      if (!to) continue
      await sendOne(tenantId, to, renderTemplate(m.template, vars), `mensagem: ${m.name}`)
    }
  } catch (err) {
    logger.error({ err }, `[WhatsApp] Erro ao disparar ${trigger}`)
  }
}

// Atalho para gatilhos de agendamento: carrega quadra e arena.
export async function dispatchBookingMessage(
  trigger: WhatsAppTrigger,
  booking: { tenantId: string | null; courtId: string; customerName: string; customerPhone: string; date: Date; startTime: string; endTime: string; totalPrice: unknown; premium?: boolean; rotating?: boolean },
): Promise<void> {
  if (!booking.tenantId || booking.rotating) return
  try {
    const [tenant, court] = await Promise.all([
      prisma.tenant.findUnique({ where: { id: booking.tenantId }, select: { name: true } }),
      prisma.court.findFirst({ where: { id: booking.courtId, tenantId: booking.tenantId }, select: { name: true } }),
    ])
    const vars = bookingVars(tenant?.name ?? '', [{
      customerName: booking.customerName,
      customerPhone: booking.customerPhone,
      date: booking.date,
      startTime: booking.startTime,
      endTime: booking.endTime,
      totalPrice: Number(booking.totalPrice ?? 0),
      courtName: court?.name ?? '',
      premium: booking.premium,
    }])
    await dispatchWhatsApp(booking.tenantId, trigger, booking.customerPhone, vars)
  } catch (err) {
    logger.error({ err }, `[WhatsApp] Erro ao preparar ${trigger}`)
  }
}

// ── Lembretes ───────────────────────────────────────────────────────────

const BR_OFFSET = '-03:00'

export async function runReminderCheck(): Promise<void> {
  // Arenas ainda sem as mensagens iniciais: cria agora (o lembrete delas
  // vem ligado conforme a antiga opção de lembrete de presença).
  const seeded = await prisma.tenantBranding.findMany({ where: { whatsappMessagesSeededAt: { not: null } }, select: { tenantId: true } })
  const toSeed = await prisma.tenant.findMany({ where: { active: true, id: { notIn: seeded.map((b) => b.tenantId) } }, select: { id: true } })
  for (const t of toSeed) {
    try { await ensureDefaultMessages(t.id) } catch (err) { logger.error({ err }, '[Lembrete] Erro ao criar mensagens iniciais') }
  }

  const reminders = await prisma.whatsAppMessage.findMany({ where: { trigger: 'BOOKING_REMINDER', active: true } })
  if (reminders.length === 0) return

  const byTenant = new Map<string, typeof reminders>()
  for (const r of reminders) {
    byTenant.set(r.tenantId, [...(byTenant.get(r.tenantId) ?? []), r])
  }

  const maxOffset = Math.max(...reminders.map((r) => r.offsetMinutes ?? 60))
  const from = new Date()
  from.setUTCHours(0, 0, 0, 0)
  from.setUTCDate(from.getUTCDate() - 1)
  const to = new Date(from)
  to.setUTCDate(to.getUTCDate() + Math.ceil(maxOffset / 1440) + 3)

  const bookings = await prisma.booking.findMany({
    where: {
      tenantId: { in: [...byTenant.keys()] },
      status: 'CONFIRMED',
      source: { not: 'RENTAL' }, // mensalista não recebe pedido de confirmação a cada semana
      rotating: false,
      date: { gte: from, lt: to },
    },
    include: { court: { select: { name: true } } },
  })
  if (bookings.length === 0) return

  const tenants = await prisma.tenant.findMany({ where: { id: { in: [...byTenant.keys()] } }, select: { id: true, name: true } })
  const owners = await prisma.tenantBranding.findMany({ where: { tenantId: { in: [...byTenant.keys()] } }, select: { tenantId: true, whatsappOwnerNumber: true } })
  const now = Date.now()
  const linkBase = env.FRONTEND_URL.replace(/\/$/, '')

  for (const b of bookings) {
    if (!b.tenantId) continue
    const dateStr = b.date.toISOString().slice(0, 10)
    const minutesUntil = (new Date(`${dateStr}T${b.startTime}:00${BR_OFFSET}`).getTime() - now) / 60000
    for (const m of byTenant.get(b.tenantId) ?? []) {
      if (!isReminderDue(minutesUntil, m.offsetMinutes ?? 60)) continue
      const to = m.recipient === 'OWNER' ? owners.find((o) => o.tenantId === b.tenantId)?.whatsappOwnerNumber : b.customerPhone
      if (!to) continue
      // Marca antes de enviar: a chave única impede envio duplicado mesmo com
      // duas instâncias do servidor rodando o agendador.
      try {
        await prisma.whatsAppMessageSend.create({ data: { tenantId: b.tenantId, messageId: m.id, bookingId: b.id } })
      } catch {
        continue // já enviado
      }
      const vars = {
        ...bookingVars(tenants.find((t) => t.id === b.tenantId)?.name ?? '', [{
          customerName: b.customerName,
          customerPhone: b.customerPhone,
          date: b.date,
          startTime: b.startTime,
          endTime: b.endTime,
          totalPrice: Number(b.totalPrice),
          courtName: b.court.name,
          premium: b.premium,
        }]),
        link: `${linkBase}/confirmar/${b.id}`,
      }
      await sendOne(b.tenantId, to, renderTemplate(m.template, vars), `lembrete: ${m.name}`)
      if (m.recipient === 'CLIENT' && !b.reminderSentAt) {
        await prisma.booking.update({ where: { id: b.id }, data: { reminderSentAt: new Date() } }).catch(() => undefined)
      }
    }
  }
}

import { prisma } from '../config/database'
import { env } from '../config/env'

/**
 * Suporte das arenas atendido no CRM MK. Os tickets continuam nascendo aqui
 * (a arena abre e conversa pelo painel), e são espelhados no CRM pela entrada
 * /api/public/support (idempotente por externalId = id daqui). As respostas
 * da equipe voltam do CRM e são gravadas aqui com id `crm_<id no CRM>`, o que
 * torna a importação idempotente sem coluna nova.
 *
 * Tudo é best-effort: falha de rede nunca quebra a ação da arena. O
 * `syncOpenTickets` (a cada 2 min) reenvia o que ficou para trás e busca as
 * respostas novas, enviando só o que o CRM ainda não tem.
 */

const PREFIX = '/api/public/support'
const REPLY_ID_PREFIX = 'crm_'
const SYNC_INTERVAL_MS = 2 * 60_000
const SYNC_WINDOW_DAYS = 60

// Situações do CRM -> situações que o painel da arena conhece.
const STATUS_FROM_CRM: Record<string, string> = {
  OPEN: 'OPEN',
  IN_PROGRESS: 'IN_PROGRESS',
  WAITING_CUSTOMER: 'IN_PROGRESS',
  RESOLVED: 'RESOLVED',
  CLOSED: 'CLOSED',
}

type CrmMessage = {
  id: string
  externalId: string | null
  authorType: string
  authorName: string | null
  body: string
  attachmentBase64: string | null
  attachmentName: string | null
  createdAt: string
}

export function isCrmSupportEnabled(): boolean {
  return !!(env.CRM_URL && env.CRM_INBOUND_API_KEY)
}

async function crmFetch(path: string, init: { method: 'GET' | 'POST'; body?: unknown }): Promise<Response> {
  return fetch(`${(env.CRM_URL as string).replace(/\/+$/, '')}${path}`, {
    method: init.method,
    headers: { 'content-type': 'application/json', 'x-api-key': env.CRM_INBOUND_API_KEY as string },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(15_000),
  })
}

async function expectOk(res: Response, what: string) {
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string }
    throw new Error(`${what}: CRM respondeu ${res.status}${body.message ? ` (${body.message})` : ''}`)
  }
}

/** Espelha o ticket no CRM (cria ou confirma que já existe). */
export async function pushTicket(ticketId: string): Promise<void> {
  if (!isCrmSupportEnabled()) return
  const t = await prisma.supportTicket.findUnique({ where: { id: ticketId } })
  if (!t) return
  const res = await crmFetch(`${PREFIX}/tickets`, {
    method: 'POST',
    body: {
      externalId: t.id,
      externalTenantId: t.tenantId,
      tenantName: t.tenantName,
      userName: t.userName,
      userEmail: t.userEmail,
      title: t.title,
      description: t.description,
      attachmentBase64: t.attachmentBase64,
      attachmentName: t.attachmentName,
      createdAt: t.createdAt.toISOString(),
    },
  })
  await expectOk(res, 'Envio do ticket')
}

/** Envia ao CRM as mensagens da arena que ele ainda não tem (as respostas que vieram do CRM ficam de fora). */
async function pushTenantMessages(ticketId: string, alreadyInCrm: Set<string> = new Set()): Promise<void> {
  const messages = await prisma.supportTicketMessage.findMany({
    where: { ticketId, authorType: 'TENANT' },
    orderBy: { createdAt: 'asc' },
  })
  for (const m of messages.filter((x) => !alreadyInCrm.has(x.id))) {
    const res = await crmFetch(`${PREFIX}/tickets/${encodeURIComponent(ticketId)}/messages`, {
      method: 'POST',
      body: {
        externalId: m.id,
        authorName: m.authorName,
        body: m.body,
        attachmentBase64: m.attachmentBase64,
        attachmentName: m.attachmentName,
        createdAt: m.createdAt.toISOString(),
      },
    })
    await expectOk(res, 'Envio da mensagem')
  }
}

/**
 * Acerta um ticket com o CRM numa leitura: traz as respostas da equipe e a situação, e envia só o que o CRM ainda
 * não tem (o ticket inteiro, se ele não o conhece; senão, as mensagens da arena que faltam).
 */
export async function syncTicket(ticketId: string): Promise<void> {
  if (!isCrmSupportEnabled()) return
  const res = await crmFetch(`${PREFIX}/tickets/${encodeURIComponent(ticketId)}/messages`, { method: 'GET' })
  if (res.status === 404) {
    // O CRM ainda não conhece o ticket (recém-aberto, ou criado antes de configurar a integração): envia agora.
    await pushTicket(ticketId)
    await pushTenantMessages(ticketId)
    return
  }
  await expectOk(res, 'Leitura das respostas')
  const data = (await res.json()) as { status: string; messages: CrmMessage[] }

  for (const m of data.messages.filter((x) => x.authorType === 'STAFF')) {
    await prisma.supportTicketMessage.upsert({
      where: { id: `${REPLY_ID_PREFIX}${m.id}` },
      update: {},
      create: {
        id: `${REPLY_ID_PREFIX}${m.id}`,
        ticketId,
        authorType: 'SUPPORT',
        authorName: m.authorName ?? 'Equipe Grupo MK',
        body: m.body,
        attachmentBase64: m.attachmentBase64,
        attachmentName: m.attachmentName,
        createdAt: new Date(m.createdAt),
      },
    })
  }

  // Mensagens da arena que o CRM já recebeu voltam com externalId = id daqui.
  const received = new Set(data.messages.map((m) => m.externalId).filter((x): x is string => !!x))
  await pushTenantMessages(ticketId, received)

  const status = STATUS_FROM_CRM[data.status]
  if (status) await prisma.supportTicket.updateMany({ where: { id: ticketId, NOT: { status } }, data: { status } })
}

/** Ticket recém-aberto ou mensagem nova da arena: sincroniza já, sem bloquear a resposta da rota. */
export function notifyTicketChanged(ticketId: string, log: (err: unknown) => void): void {
  if (!isCrmSupportEnabled()) return
  void syncTicket(ticketId).catch(log)
}

/** Sincroniza os tickets ainda em aberto (uma leitura por ticket; só envia o que faltar). */
export async function syncOpenTickets(): Promise<number> {
  if (!isCrmSupportEnabled()) return 0
  const since = new Date(Date.now() - SYNC_WINDOW_DAYS * 86_400_000)
  const tickets = await prisma.supportTicket.findMany({
    where: { status: { not: 'CLOSED' }, updatedAt: { gte: since } },
    select: { id: true },
    orderBy: { updatedAt: 'desc' },
    take: 200,
  })
  for (const t of tickets) {
    try {
      await syncTicket(t.id)
    } catch (err) {
      console.error(`[Suporte CRM] Falha ao sincronizar o ticket ${t.id}:`, (err as Error).message)
    }
  }
  return tickets.length
}

let timer: NodeJS.Timeout | null = null

export function startCrmSupportSync(): void {
  if (timer || !isCrmSupportEnabled()) return
  const run = () => {
    syncOpenTickets().catch((err) => console.error('[Suporte CRM] Falha na sincronização:', (err as Error).message))
  }
  run()
  timer = setInterval(run, SYNC_INTERVAL_MS)
  timer.unref()
}

export function stopCrmSupportSync(): void {
  if (timer) clearInterval(timer)
  timer = null
}

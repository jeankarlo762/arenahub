import { logger } from '../shared/config/logger'
import { prisma } from '../shared/config/database'
import { env } from '../shared/config/env'
import { withJobLock } from '../shared/lib/job-lock'

export type SiteLeadInput = {
  contactName: string
  arenaName: string
  address?: string
  phone: string
  email: string
}

/**
 * Leads do formulário "Tenho interesse" do site que ainda não chegaram ao CRM ficam guardados aqui, na tabela
 * PipelineLead (que sobrou do comercial antigo), com esta etapa — e são reenviados pelo `retryPendingSiteLeads`.
 * Depois de entregues, passam para SITE_LEAD_SENT. Assim nenhum lead se perde se o CRM estiver fora do ar.
 */
export const SITE_LEAD_PENDING = 'CRM_PENDENTE'
export const SITE_LEAD_SENT = 'CRM_ENVIADO'
const RETRY_INTERVAL_MS = 5 * 60_000

export function isCrmLeadForwardEnabled(): boolean {
  return !!(env.CRM_URL && env.CRM_INBOUND_API_KEY)
}

/** Repassa o lead para o funil do CRM MK (POST /api/public/site-leads, mesma chave ArenaHub -> CRM dos tickets). */
export async function forwardSiteLeadToCrm(input: SiteLeadInput): Promise<{ id: string }> {
  if (!isCrmLeadForwardEnabled()) {
    throw new Error('Integração com o CRM não configurada (CRM_URL e CRM_INBOUND_API_KEY)')
  }
  const res = await fetch(`${(env.CRM_URL as string).replace(/\/+$/, '')}/api/public/site-leads`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': env.CRM_INBOUND_API_KEY as string },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(15_000),
  })
  const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string }
  if (!res.ok || !body.id) throw new Error(`CRM respondeu ${res.status}${body.message ? ` (${body.message})` : ''}`)
  return { id: body.id }
}

/** Recebe o lead do site: entrega ao CRM na hora ou, se não der, guarda para reenviar. Nunca descarta. */
export async function submitSiteLead(input: SiteLeadInput, log: (err: unknown) => void): Promise<{ id: string; queued: boolean }> {
  try {
    return { ...(await forwardSiteLeadToCrm(input)), queued: false }
  } catch (err) {
    log(err)
    const saved = await prisma.pipelineLead.create({
      data: {
        stage: SITE_LEAD_PENDING,
        arenaName: input.arenaName,
        contactName: input.contactName,
        email: input.email,
        phone: input.phone,
        address: input.address ?? null,
        notes: 'Origem: formulário do site público (aguardando envio ao CRM)',
      },
      select: { id: true },
    })
    return { id: saved.id, queued: true }
  }
}

/** Reenvia ao CRM os leads do site que ficaram guardados. */
export async function retryPendingSiteLeads(): Promise<number> {
  if (!isCrmLeadForwardEnabled()) return 0
  const pending = await prisma.pipelineLead.findMany({
    where: { stage: SITE_LEAD_PENDING },
    orderBy: { createdAt: 'asc' },
    take: 50,
  })
  let sent = 0
  for (const lead of pending) {
    try {
      const { id } = await forwardSiteLeadToCrm({
        contactName: lead.contactName,
        arenaName: lead.arenaName,
        address: lead.address ?? undefined,
        phone: lead.phone,
        email: lead.email,
      })
      await prisma.pipelineLead.update({
        where: { id: lead.id },
        data: { stage: SITE_LEAD_SENT, stageChangedAt: new Date(), notes: `Origem: formulário do site público (enviado ao CRM: lead ${id})` },
      })
      sent++
    } catch (err) {
      logger.error({ err }, `[Leads do site] Falha ao reenviar o lead ${lead.id} ao CRM`)
      break // CRM fora do ar: tenta o resto no próximo ciclo
    }
  }
  return sent
}

let timer: NodeJS.Timeout | null = null

export function startSiteLeadRetry(): void {
  if (timer || !isCrmLeadForwardEnabled()) return
  const run = () => {
    withJobLock('leads-site', retryPendingSiteLeads).catch((err) => logger.error({ err }, '[Leads do site] Falha no reenvio'))
  }
  run()
  timer = setInterval(run, RETRY_INTERVAL_MS)
  timer.unref()
}

export function stopSiteLeadRetry(): void {
  if (timer) clearInterval(timer)
  timer = null
}

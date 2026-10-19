import { env } from '../config/env'

export type SiteLeadInput = {
  contactName: string
  arenaName: string
  address?: string
  phone: string
  email: string
}

/**
 * Repassa o lead do formulário "Tenho interesse" do site para o funil do CRM MK
 * (POST /api/public/site-leads, mesma chave ArenaHub -> CRM dos tickets de suporte).
 */
export async function forwardSiteLeadToCrm(input: SiteLeadInput): Promise<{ id: string }> {
  if (!env.CRM_URL || !env.CRM_INBOUND_API_KEY) {
    throw new Error('Integração com o CRM não configurada (CRM_URL e CRM_INBOUND_API_KEY)')
  }
  const res = await fetch(`${env.CRM_URL.replace(/\/+$/, '')}/api/public/site-leads`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': env.CRM_INBOUND_API_KEY },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(15_000),
  })
  const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string }
  if (!res.ok || !body.id) throw new Error(`CRM respondeu ${res.status}${body.message ? ` (${body.message})` : ''}`)
  return { id: body.id }
}

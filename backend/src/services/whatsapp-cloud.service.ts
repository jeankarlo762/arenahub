import { logger } from '../shared/config/logger'
import { prisma } from '../shared/config/database'
import { encryptSecret, decryptSecret } from '../shared/security/crypto'
import { createSystemAlert } from './system-alert.service'

// Integração com a API oficial do WhatsApp (Meta Cloud API), como alternativa
// ao Baileys (QR, não-oficial). Dois métodos:
// - DEVELOPER: a arena cola o próprio WABA ID / Phone Number ID / Access
//   Token (App/token dela mesma no Meta Business Manager) — não depende de
//   nada configurado pela MK.
// - COEXISTENCE: Embedded Signup usando o App global da MK (modelo "Tech
//   Provider"), mantém o WhatsApp Business App funcionando no celular.
// Docs: https://developers.facebook.com/docs/whatsapp/cloud-api

const CONFIG_ID = 'default'
const GRAPH_VERSION = 'v21.0'
const GRAPH_URL = `https://graph.facebook.com/${GRAPH_VERSION}`

// ─── Config global (MK) — só usada pelo método Coexistência ─────────────────

async function getGlobalRow() {
  return prisma.whatsAppCloudConfig.findUnique({ where: { id: CONFIG_ID } })
}

export async function getGlobalConfig() {
  const row = await getGlobalRow()
  return {
    configured: !!(row?.appId && row?.appSecretEnc && row?.embeddedSignupConfigId),
    appId: row?.appId ?? null,
    embeddedSignupConfigId: row?.embeddedSignupConfigId ?? null,
    active: row?.active ?? true,
  }
}

export async function setGlobalConfig(data: {
  appId?: string
  appSecret?: string
  embeddedSignupConfigId?: string
  webhookVerifyToken?: string
  active?: boolean
}) {
  const update: Record<string, unknown> = {}
  if (data.appId !== undefined) update.appId = data.appId.trim() || null
  if (data.appSecret !== undefined && data.appSecret.trim() !== '') {
    update.appSecretEnc = encryptSecret(data.appSecret.trim())
  }
  if (data.embeddedSignupConfigId !== undefined) update.embeddedSignupConfigId = data.embeddedSignupConfigId.trim() || null
  if (data.webhookVerifyToken !== undefined) update.webhookVerifyToken = data.webhookVerifyToken.trim() || null
  if (data.active !== undefined) update.active = data.active
  await prisma.whatsAppCloudConfig.upsert({
    where: { id: CONFIG_ID },
    create: { id: CONFIG_ID, ...update },
    update,
  })
  return getGlobalConfig()
}

// Só os campos públicos — nunca o secret — pro SDK do frontend inicializar.
export async function getEmbeddedSignupParams() {
  const row = await getGlobalRow()
  if (!row?.appId || !row?.embeddedSignupConfigId || row.active === false) {
    throw Object.assign(
      new Error('Coexistência não configurada — a MK ainda não preencheu o App do WhatsApp em Integrações'),
      { statusCode: 400 },
    )
  }
  return { appId: row.appId, configId: row.embeddedSignupConfigId }
}

async function verifyWebhookToken(token: string): Promise<boolean> {
  const row = await getGlobalRow()
  return !!row?.webhookVerifyToken && row.webhookVerifyToken === token
}

// ─── Config por tenant ────────────────────────────────────────────────────

function tenantPublic(row: {
  method: string
  displayPhone: string | null
  status: string
  lastError: string | null
  connectedAt: Date | null
} | null) {
  if (!row) return { connected: false, method: null, displayPhone: null, status: 'PENDING', lastError: null, connectedAt: null }
  return {
    connected: row.status === 'ACTIVE',
    method: row.method,
    displayPhone: row.displayPhone,
    status: row.status,
    lastError: row.lastError,
    connectedAt: row.connectedAt,
  }
}

export async function getTenantStatus(tenantId: string) {
  const row = await prisma.tenantWhatsAppCloud.findUnique({ where: { tenantId } })
  return tenantPublic(row)
}

// Exportado pro despachante (whatsapp.service.ts) poder resolver a config
// uma vez só e reaproveitar em `sendCloudMessage`, em vez de consultar o
// banco duas vezes (uma pra saber "tem cloud configurado?", outra pra
// mandar) a cada mensagem enviada.
export async function getActiveTenantConfig(tenantId: string) {
  const row = await prisma.tenantWhatsAppCloud.findUnique({ where: { tenantId } })
  if (!row || row.status !== 'ACTIVE' || !row.phoneNumberId || !row.accessTokenEnc) return null
  return { phoneNumberId: row.phoneNumberId, accessToken: decryptSecret(row.accessTokenEnc) }
}

export async function isCloudConfigured(tenantId: string): Promise<boolean> {
  return !!(await getActiveTenantConfig(tenantId))
}

// Salva as credenciais coladas manualmente e valida chamando a Graph API
// antes de marcar como ativa.
export async function saveDeveloperCredentials(
  tenantId: string,
  data: { wabaId: string; phoneNumberId: string; accessToken: string },
) {
  const wabaId = data.wabaId.trim()
  const phoneNumberId = data.phoneNumberId.trim()
  const accessToken = data.accessToken.trim()

  try {
    const res = await fetch(`${GRAPH_URL}/${phoneNumberId}?fields=display_phone_number,verified_name`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    const json = (await res.json().catch(() => ({}))) as { display_phone_number?: string; error?: { message?: string } }
    if (!res.ok) {
      throw new Error(json?.error?.message || 'Não foi possível validar o Phone Number ID/Token')
    }

    return tenantPublic(
      await prisma.tenantWhatsAppCloud.upsert({
        where: { tenantId },
        create: {
          tenantId, method: 'DEVELOPER', wabaId, phoneNumberId,
          accessTokenEnc: encryptSecret(accessToken),
          displayPhone: json.display_phone_number ?? null,
          status: 'ACTIVE', connectedAt: new Date(),
        },
        update: {
          method: 'DEVELOPER', wabaId, phoneNumberId,
          accessTokenEnc: encryptSecret(accessToken),
          displayPhone: json.display_phone_number ?? null,
          status: 'ACTIVE', lastError: null, connectedAt: new Date(),
        },
      }),
    )
  } catch (err: unknown) {
    const msg = (err as { message?: string }).message ?? 'Falha ao validar credenciais'
    await prisma.tenantWhatsAppCloud.upsert({
      where: { tenantId },
      create: { tenantId, method: 'DEVELOPER', wabaId, phoneNumberId, status: 'ERROR', lastError: msg },
      update: { method: 'DEVELOPER', status: 'ERROR', lastError: msg },
    })
    throw Object.assign(new Error(msg), { statusCode: 400 })
  }
}

// Troca o `code` do Embedded Signup por um token de sistema, usando o App
// global da MK. wabaId/phoneNumberId vêm do evento WA_EMBEDDED_SIGNUP que o
// frontend captura durante o popup (a Meta não devolve isso na troca do code).
export async function exchangeEmbeddedSignupCode(
  tenantId: string,
  data: { code: string; wabaId: string; phoneNumberId: string },
) {
  const row = await getGlobalRow()
  if (!row?.appId || !row?.appSecretEnc) {
    throw Object.assign(new Error('Coexistência não configurada — a MK ainda não preencheu o App do WhatsApp'), { statusCode: 400 })
  }
  const appSecret = decryptSecret(row.appSecretEnc)

  try {
    const params = new URLSearchParams({
      client_id: row.appId,
      client_secret: appSecret,
      code: data.code,
    })
    const res = await fetch(`${GRAPH_URL}/oauth/access_token?${params.toString()}`)
    const json = (await res.json().catch(() => ({}))) as { access_token?: string; error?: { message?: string } }
    if (!res.ok || !json.access_token) {
      throw new Error(json?.error?.message || 'Falha ao trocar o código pelo token de acesso')
    }

    const infoRes = await fetch(`${GRAPH_URL}/${data.phoneNumberId}?fields=display_phone_number`, {
      headers: { Authorization: `Bearer ${json.access_token}` },
    })
    const infoJson = (await infoRes.json().catch(() => ({}))) as { display_phone_number?: string }

    return tenantPublic(
      await prisma.tenantWhatsAppCloud.upsert({
        where: { tenantId },
        create: {
          tenantId, method: 'COEXISTENCE', wabaId: data.wabaId, phoneNumberId: data.phoneNumberId,
          accessTokenEnc: encryptSecret(json.access_token),
          displayPhone: infoJson.display_phone_number ?? null,
          status: 'ACTIVE', connectedAt: new Date(),
        },
        update: {
          method: 'COEXISTENCE', wabaId: data.wabaId, phoneNumberId: data.phoneNumberId,
          accessTokenEnc: encryptSecret(json.access_token),
          displayPhone: infoJson.display_phone_number ?? null,
          status: 'ACTIVE', lastError: null, connectedAt: new Date(),
        },
      }),
    )
  } catch (err: unknown) {
    const msg = (err as { message?: string }).message ?? 'Falha ao concluir a Coexistência'
    await prisma.tenantWhatsAppCloud.upsert({
      where: { tenantId },
      create: { tenantId, method: 'COEXISTENCE', status: 'ERROR', lastError: msg },
      update: { method: 'COEXISTENCE', status: 'ERROR', lastError: msg },
    })
    throw Object.assign(new Error(msg), { statusCode: 400 })
  }
}

export async function disconnectCloud(tenantId: string) {
  await prisma.tenantWhatsAppCloud.deleteMany({ where: { tenantId } })
}

// Mesma normalização de telefone BR usada no Baileys (aceita com/sem o 9º
// dígito) — a Cloud API não valida se o número existe antes de enviar, então
// mandamos com o 9º dígito quando presente (padrão atual da maioria das linhas).
function formatPhoneE164(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  return digits.startsWith('55') ? digits : `55${digits}`
}

export async function sendCloudMessage(
  tenantId: string,
  to: string,
  text: string,
  preloadedConfig?: { phoneNumberId: string; accessToken: string } | null,
): Promise<void> {
  const config = preloadedConfig !== undefined ? preloadedConfig : await getActiveTenantConfig(tenantId)
  if (!config) return // dispatcher já checou isCloudConfigured antes de chamar

  try {
    const res = await fetch(`${GRAPH_URL}/${config.phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.accessToken}`,
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: formatPhoneE164(to),
        type: 'text',
        text: { body: text },
      }),
    })
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } }
      throw new Error(json?.error?.message || `Falha no envio (HTTP ${res.status})`)
    }
    logger.info(`[WhatsAppCloud] Mensagem enviada para ${to} (tenant=${tenantId})`)
  } catch (err) {
    logger.error({ err }, `[WhatsAppCloud] Erro ao enviar mensagem para ${to} (tenant=${tenantId})`)
    await createSystemAlert({
      tenantId,
      channel: 'WHATSAPP',
      context: 'envio-mensagem-cloud',
      recipient: to,
      error: err instanceof Error ? err.message : String(err),
    })
  }
}

export { verifyWebhookToken }

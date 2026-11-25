import { prisma } from '../shared/config/database'
import { env } from '../shared/config/env'
import { encryptSecret, decryptSecret } from '../shared/security/crypto'
import { createSystemAlert } from './system-alert.service'

// Envio de WhatsApp pela API oficial (Meta Cloud API) com UM número só, da
// plataforma (MK), para todas as arenas: confirmação/lembrete ao cliente e
// aviso ao dono. A arena não conecta nada — não há risco de banimento do
// número dela. Mais pra frente dá pra separar números por região/lote; o
// ponto de troca é `getPlatformSender`.
// Docs: https://developers.facebook.com/docs/whatsapp/cloud-api

const CONFIG_ID = 'default'
const GRAPH_VERSION = 'v21.0'
const GRAPH_URL = `https://graph.facebook.com/${GRAPH_VERSION}`

// Erros da Meta que significam "janela de 24h fechada / precisa de template".
const REENGAGEMENT_CODES = new Set([131047, 131051])

interface PlatformSender {
  phoneNumberId: string
  accessToken: string
  fallbackTemplateName: string | null
  fallbackTemplateLang: string
}

async function getGlobalRow() {
  return prisma.whatsAppCloudConfig.findUnique({ where: { id: CONFIG_ID } })
}

// Remetente efetivo: o cadastrado no painel tem prioridade; as env vars
// servem de alternativa (ex.: subir direto pelo Railway).
export async function getPlatformSender(): Promise<PlatformSender | null> {
  const row = await getGlobalRow()
  if (row?.active === false) return null
  const phoneNumberId = row?.phoneNumberId || env.WHATSAPP_CLOUD_PHONE_NUMBER_ID
  const accessToken = row?.accessTokenEnc ? decryptSecret(row.accessTokenEnc) : env.WHATSAPP_CLOUD_ACCESS_TOKEN
  if (!phoneNumberId || !accessToken) return null
  return {
    phoneNumberId,
    accessToken,
    fallbackTemplateName: row?.fallbackTemplateName || env.WHATSAPP_CLOUD_FALLBACK_TEMPLATE || null,
    fallbackTemplateLang: row?.fallbackTemplateLang || env.WHATSAPP_CLOUD_FALLBACK_LANG,
  }
}

export async function getGlobalConfig() {
  const row = await getGlobalRow()
  const sender = await getPlatformSender()
  return {
    configured: !!sender,
    source: row?.phoneNumberId && row.accessTokenEnc ? 'panel' : sender ? 'env' : null,
    phoneNumberId: row?.phoneNumberId ?? env.WHATSAPP_CLOUD_PHONE_NUMBER_ID ?? null,
    wabaId: row?.wabaId ?? null,
    displayPhone: row?.displayPhone ?? null,
    fallbackTemplateName: sender?.fallbackTemplateName ?? null,
    fallbackTemplateLang: sender?.fallbackTemplateLang ?? null,
    active: row?.active ?? true,
  }
}

export async function setGlobalConfig(data: {
  wabaId?: string
  phoneNumberId?: string
  accessToken?: string
  fallbackTemplateName?: string
  fallbackTemplateLang?: string
  webhookVerifyToken?: string
  active?: boolean
}) {
  const update: Record<string, unknown> = {}
  if (data.wabaId !== undefined) update.wabaId = data.wabaId.trim() || null
  if (data.fallbackTemplateName !== undefined) update.fallbackTemplateName = data.fallbackTemplateName.trim() || null
  if (data.fallbackTemplateLang !== undefined) update.fallbackTemplateLang = data.fallbackTemplateLang.trim() || null
  if (data.webhookVerifyToken !== undefined) update.webhookVerifyToken = data.webhookVerifyToken.trim() || null
  if (data.active !== undefined) update.active = data.active

  // Número/token: valida na Graph API antes de gravar, pra não salvar credencial inútil.
  if (data.phoneNumberId !== undefined || (data.accessToken !== undefined && data.accessToken.trim() !== '')) {
    const current = await getGlobalRow()
    const phoneNumberId = (data.phoneNumberId ?? current?.phoneNumberId ?? '').trim()
    const accessToken = data.accessToken?.trim() || (current?.accessTokenEnc ? decryptSecret(current.accessTokenEnc) : '')
    if (!phoneNumberId || !accessToken) {
      throw Object.assign(new Error('Informe o Phone Number ID e o Access Token'), { statusCode: 400 })
    }
    const res = await fetch(`${GRAPH_URL}/${phoneNumberId}?fields=display_phone_number,verified_name`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    const json = (await res.json().catch(() => ({}))) as { display_phone_number?: string; error?: { message?: string } }
    if (!res.ok) {
      throw Object.assign(new Error(json?.error?.message || 'Não foi possível validar o Phone Number ID/Token'), { statusCode: 400 })
    }
    update.phoneNumberId = phoneNumberId
    update.accessTokenEnc = encryptSecret(accessToken)
    update.displayPhone = json.display_phone_number ?? null
  }

  await prisma.whatsAppCloudConfig.upsert({
    where: { id: CONFIG_ID },
    create: { id: CONFIG_ID, ...update },
    update,
  })
  return getGlobalConfig()
}

export async function verifyWebhookToken(token: string): Promise<boolean> {
  const row = await getGlobalRow()
  return !!row?.webhookVerifyToken && row.webhookVerifyToken === token
}

// Telefone BR em formato internacional. A Cloud API não valida se o número
// existe antes de enviar; mandamos com o 9º dígito quando presente.
function formatPhoneE164(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  return digits.startsWith('55') ? digits : `55${digits}`
}

async function postMessage(sender: PlatformSender, payload: Record<string, unknown>): Promise<{ ok: true } | { ok: false; code?: number; message: string }> {
  const res = await fetch(`${GRAPH_URL}/${sender.phoneNumberId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sender.accessToken}` },
    body: JSON.stringify({ messaging_product: 'whatsapp', ...payload }),
  })
  if (res.ok) return { ok: true }
  const json = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: number } }
  return { ok: false, code: json?.error?.code, message: json?.error?.message || `Falha no envio (HTTP ${res.status})` }
}

// A variável de template não aceita quebra de linha nem espaços em excesso.
function templateParam(text: string): string {
  return text.replace(/\s*\n+\s*/g, ' · ').replace(/ {2,}/g, ' ').slice(0, 1000)
}

// Envia pelo número da plataforma. Nunca lança: falha vira alerta da arena
// (mesmo contrato do envio anterior, o fluxo de quem chama segue normal).
export async function sendCloudMessage(tenantId: string, to: string, text: string): Promise<void> {
  const recipient = formatPhoneE164(to)
  try {
    const sender = await getPlatformSender()
    if (!sender) throw new Error('WhatsApp oficial não configurado na plataforma (número da MK)')

    let result = await postMessage(sender, { to: recipient, type: 'text', text: { body: text } })

    // Fora da janela de 24h a Meta só aceita template aprovado.
    if (!result.ok && result.code !== undefined && REENGAGEMENT_CODES.has(result.code) && sender.fallbackTemplateName) {
      result = await postMessage(sender, {
        to: recipient,
        type: 'template',
        template: {
          name: sender.fallbackTemplateName,
          language: { code: sender.fallbackTemplateLang },
          components: [{ type: 'body', parameters: [{ type: 'text', text: templateParam(text) }] }],
        },
      })
    }
    if (!result.ok) throw new Error(result.message)
    console.log(`[WhatsAppCloud] Mensagem enviada para ${to} (tenant=${tenantId})`)
  } catch (err) {
    console.error(`[WhatsAppCloud] Erro ao enviar mensagem para ${to} (tenant=${tenantId}):`, err)
    await createSystemAlert({
      tenantId,
      channel: 'WHATSAPP',
      context: 'envio-mensagem-cloud',
      recipient: to,
      error: err instanceof Error ? err.message : String(err),
    })
  }
}

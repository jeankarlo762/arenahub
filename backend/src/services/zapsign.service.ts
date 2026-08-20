import crypto from 'node:crypto'
import { prisma } from '../config/database'
import { env } from '../config/env'
import { encryptSecret, decryptSecret } from '../utils/crypto'

// Integração com o ZapSign (assinatura eletrônica). O token é configurado pelo
// super admin na aba Integrações (guardado criptografado no banco).
// Docs: https://docs.zapsign.com.br/

const CONFIG_ID = 'default'
const PROD_URL = 'https://api.zapsign.com.br/api/v1'
const SANDBOX_URL = 'https://sandbox.api.zapsign.com.br/api/v1'

async function getRow() {
  return prisma.zapSignConfig.findUnique({ where: { id: CONFIG_ID } })
}

// Token efetivo: prioriza o do banco (UI); cai para a env, se houver.
async function getToken(): Promise<string | null> {
  const row = await getRow()
  if (row?.active === false) return null
  if (row?.apiTokenEnc) return decryptSecret(row.apiTokenEnc)
  return env.ZAPSIGN_API_TOKEN ?? null
}

async function getBaseUrl(): Promise<string> {
  const row = await getRow()
  if (row?.apiTokenEnc) return row.sandbox ? SANDBOX_URL : PROD_URL
  return env.ZAPSIGN_BASE_URL
}

// Config pública (sem expor o token) para o painel.
export async function getConfig() {
  const row = await getRow()
  return {
    configured: !!row?.apiTokenEnc || !!env.ZAPSIGN_API_TOKEN,
    sandbox: row?.sandbox ?? false,
    active: row?.active ?? true,
    // Segredo do path do webhook: precisa ser colado na URL configurada no
    // painel do ZapSign (…/api/zapsign/webhook/<webhookSecret>) pra que o
    // endpoint aceite os eventos recebidos.
    webhookSecret: await ensureWebhookSecret(),
  }
}

// Segredo aleatório que autentica o remetente do webhook (a URL configurada
// no ZapSign precisa incluí-lo). Gerado uma única vez e guardado criptografado.
async function ensureWebhookSecret(): Promise<string> {
  const row = await getRow()
  if (row?.webhookSecretEnc) return decryptSecret(row.webhookSecretEnc)
  const secret = crypto.randomBytes(24).toString('hex')
  await prisma.zapSignConfig.upsert({
    where: { id: CONFIG_ID },
    create: { id: CONFIG_ID, webhookSecretEnc: encryptSecret(secret) },
    update: { webhookSecretEnc: encryptSecret(secret) },
  })
  return secret
}

// Usado pela rota do webhook para validar o segredo recebido na URL.
export async function getWebhookSecret(): Promise<string | null> {
  const row = await getRow()
  if (!row?.webhookSecretEnc) return null
  return decryptSecret(row.webhookSecretEnc)
}

export async function setConfig(data: { apiToken?: string; sandbox?: boolean; active?: boolean }) {
  const update: Record<string, unknown> = {}
  if (data.apiToken !== undefined && data.apiToken.trim() !== '') {
    update.apiTokenEnc = encryptSecret(data.apiToken.trim())
  }
  if (data.sandbox !== undefined) update.sandbox = data.sandbox
  if (data.active !== undefined) update.active = data.active
  await prisma.zapSignConfig.upsert({
    where: { id: CONFIG_ID },
    create: { id: CONFIG_ID, ...update },
    update,
  })
  return getConfig()
}

export async function isZapSignConfigured(): Promise<boolean> {
  return !!(await getToken())
}

interface CreateDocInput {
  name: string
  base64Pdf: string
  signerName: string
  signerEmail?: string | null
  signerPhone?: string | null
  externalId: string
}

interface CreateDocResult {
  token: string
  signUrl: string | null
}

// Cria um documento no ZapSign a partir do PDF (base64) e adiciona o signatário.
// O ZapSign envia o e-mail/WhatsApp com o link de assinatura automaticamente.
export async function createDocument(input: CreateDocInput): Promise<CreateDocResult> {
  const token = await getToken()
  if (!token) {
    throw Object.assign(new Error('ZapSign não configurado (defina o token na aba Integrações)'), { statusCode: 400 })
  }
  const baseUrl = await getBaseUrl()
  // Garante que o segredo do webhook já exista antes do primeiro documento
  // ser enviado — sem ele, o webhook de assinatura chegaria e seria rejeitado.
  await ensureWebhookSecret()

  const signer: Record<string, unknown> = {
    name: input.signerName,
    send_automatic_email: true,
  }
  if (input.signerEmail) signer.email = input.signerEmail
  if (input.signerPhone) {
    signer.phone_country = '55'
    signer.phone_number = input.signerPhone.replace(/\D/g, '').replace(/^55/, '')
    signer.send_automatic_whatsapp = true
  }

  const res = await fetch(`${baseUrl}/docs/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      name: input.name,
      base64_pdf: input.base64Pdf,
      external_id: input.externalId,
      signers: [signer],
    }),
  })

  const json = (await res.json().catch(() => ({}))) as {
    token?: string
    signers?: { sign_url?: string; token?: string }[]
    message?: string
    error?: string
  }

  if (!res.ok || !json.token) {
    throw Object.assign(
      new Error(json.message || json.error || 'Falha ao criar documento no ZapSign'),
      { statusCode: 502 },
    )
  }

  return { token: json.token, signUrl: json.signers?.[0]?.sign_url ?? null }
}

// Normaliza o payload do webhook do ZapSign para o que precisamos.
export interface ZapSignWebhook {
  token?: string
  externalId?: string
  status?: string
  signedFileUrl?: string
  isSigned: boolean
}

export function parseWebhook(body: unknown): ZapSignWebhook {
  const b = (body ?? {}) as Record<string, unknown>
  const status = (b.status as string) ?? ''
  const signedFileUrl = (b.signed_file as string) || (b.signed_file_url as string) || undefined
  const eventType = (b.event_type as string) ?? ''
  const isSigned = status === 'signed' || eventType === 'doc_signed' || !!signedFileUrl
  return {
    token: (b.token as string) || undefined,
    externalId: (b.external_id as string) || undefined,
    status,
    signedFileUrl,
    isSigned,
  }
}

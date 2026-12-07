import { logger } from '../../shared/config/logger'
import crypto from 'node:crypto'
import { prisma } from '../../shared/config/database'
import { env } from '../../shared/config/env'
import { decryptSecret, encryptSecret } from '../../shared/security/crypto'
import { BadRequestError } from '../../shared/http/errors'
import * as asaas from './asaas.client'
import type { AsaasCredentials, AsaasPayment } from './asaas.client'

// Pix do link público pela conta Asaas do PRÓPRIO dono da arena (modo ASAAS do TenantPixConfig).
// Diferente do Pix estático, aqui dá para saber se o dinheiro caiu: cada checkout gera um QR Code com
// valor, um pagamento só e prazo; quando o cliente paga, o Asaas cria a cobrança e avisa o ArenaHub
// pelo webhook. A reserva só nasce depois disso (ver routes/public.routes.ts).

type AsaasConfigRow = {
  tenantId: string
  asaasApiKeyEnc: string | null
  asaasSandbox: boolean
  asaasAddressKey: string | null
  asaasWebhookId: string | null
  asaasWebhookTokenEnc: string | null
}

/** Credenciais do Asaas gravadas para a arena, ou null se ela não conectou a conta. */
export function credentialsOf(row: AsaasConfigRow): AsaasCredentials | null {
  if (!row.asaasApiKeyEnc) return null
  return { apiKey: decryptSecret(row.asaasApiKeyEnc), sandbox: row.asaasSandbox }
}

/** Endereço que o Asaas chama quando um Pix é recebido. Um por arena (o token também é por arena). */
export function webhookUrl(tenantId: string): string | null {
  if (!env.BACKEND_URL) return null
  return `${env.BACKEND_URL.replace(/\/$/, '')}/api/public/webhooks/asaas/${tenantId}`
}

export interface AsaasConnection {
  asaasApiKeyEnc: string
  asaasSandbox: boolean
  asaasAddressKey: string
  asaasAccountName: string | null
  asaasWebhookId: string
  asaasWebhookTokenEnc: string
}

/**
 * Valida a API key, escolhe a chave Pix da conta que vai receber e cadastra o webhook do ArenaHub na
 * conta do dono. Desfaz o webhook antigo (se havia) só depois que o novo deu certo.
 */
export async function connectAsaas(
  tenantId: string,
  apiKey: string,
  sandbox: boolean,
  previous: AsaasConfigRow | null,
): Promise<AsaasConnection> {
  const url = webhookUrl(tenantId)
  if (!url) {
    throw new BadRequestError('Defina BACKEND_URL no servidor do ArenaHub (endereço público do backend) para o Asaas avisar os pagamentos.')
  }
  const creds: AsaasCredentials = { apiKey: apiKey.trim(), sandbox }

  const keys = await call(() => asaas.listActivePixKeys(creds))
  if (keys.length === 0) {
    throw new BadRequestError('Sua conta Asaas não tem chave Pix ativa. Cadastre uma chave Pix no Asaas e tente de novo.')
  }
  // Prefere chave aleatória (não expõe CPF/telefone do dono no comprovante do cliente).
  const addressKey = (keys.find((k) => k.type === 'EVP') ?? keys[0]).key
  const accountName = await asaas.getAccountName(creds)

  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { email: true } })
  const authToken = crypto.randomBytes(32).toString('hex') // 64 caracteres (o Asaas pede 32 a 255)
  const webhook = await call(() => asaas.createWebhook(creds, { url, email: tenant?.email ?? 'contato@grupomksistemas.com.br', authToken }))

  if (previous?.asaasWebhookId) {
    const oldCreds = safeCredentials(previous)
    if (oldCreds) await asaas.deleteWebhook(oldCreds, previous.asaasWebhookId).catch(() => undefined)
  }

  return {
    asaasApiKeyEnc: encryptSecret(creds.apiKey),
    asaasSandbox: sandbox,
    asaasAddressKey: addressKey,
    asaasAccountName: accountName,
    asaasWebhookId: webhook.id,
    asaasWebhookTokenEnc: encryptSecret(authToken),
  }
}

/** Remove o webhook do ArenaHub da conta Asaas do dono (ao desconectar). Best-effort. */
export async function disconnectAsaas(row: AsaasConfigRow): Promise<void> {
  const creds = safeCredentials(row)
  if (creds && row.asaasWebhookId) await asaas.deleteWebhook(creds, row.asaasWebhookId).catch(() => undefined)
}

/** Confere o token que o Asaas manda no header `asaas-access-token` (comparação em tempo constante). */
export function isValidWebhookToken(row: AsaasConfigRow, token: string | undefined): boolean {
  if (!token || !row.asaasWebhookTokenEnc) return false
  let expected: string
  try {
    expected = decryptSecret(row.asaasWebhookTokenEnc)
  } catch {
    return false
  }
  const a = Buffer.from(token)
  const b = Buffer.from(expected)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

/**
 * Procura, direto na API do Asaas, um Pix recebido em algum dos QR Codes do checkout com pelo menos o
 * valor cobrado. É a única fonte de verdade do pagamento: o corpo do webhook nunca é usado como prova.
 */
export async function findPaidPayment(
  creds: AsaasCredentials,
  pixQrCodeIds: string[],
  minAmount: number,
): Promise<AsaasPayment | null> {
  for (const qrId of pixQrCodeIds) {
    const payments = await asaas.listPaymentsByQrCode(creds, qrId)
    const paid = payments.find((p) => asaas.PAID_STATUSES.has(p.status) && p.value >= minAmount - 0.009)
    if (paid) return paid
  }
  return null
}

/** Estorna um Pix pago cujo horário não pôde ser reservado. Devolve false se o Asaas recusou. */
export async function refund(creds: AsaasCredentials, paymentId: string, reason: string): Promise<boolean> {
  try {
    await asaas.refundPayment(creds, paymentId, reason)
    return true
  } catch (err) {
    logger.error({ paymentId, err }, '[pix/asaas] falha ao estornar')
    return false
  }
}

function safeCredentials(row: AsaasConfigRow): AsaasCredentials | null {
  try {
    return credentialsOf(row)
  } catch {
    return null
  }
}

/** Converte erro do Asaas em 400 com a mensagem dele (é o dono quem precisa ler e corrigir). */
async function call<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (err) {
    if (err instanceof asaas.AsaasError) throw new BadRequestError(`Asaas: ${err.message}`)
    throw err
  }
}

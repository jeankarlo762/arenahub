import QRCode from 'qrcode'
import { prisma } from '../../shared/config/database'
import { getTenantId } from '../../shared/config/tenant-context'
import { BadRequestError, ForbiddenError } from '../../shared/http/errors'
import { getFeatureFlags } from '../../services/feature-flags.service'
import { buildPixPayload } from './pix-payload'
import { normalizePixKey, type PixKeyType } from './pix-key'
import type { PixConfigInput } from './pix.schema'
import * as asaasPix from './asaas-pix.service'
import { createPixQrCode, deletePixQrCode, type AsaasCredentials } from './asaas.client'

/** STATIC = Pix na chave do dono, conferido por ele; ASAAS = confirmado automaticamente pelo Asaas. */
export type PixMode = 'STATIC' | 'ASAAS'

export interface PixConfigView {
  mode: PixMode
  keyType: PixKeyType | ''
  key: string
  receiverName: string
  city: string
  depositPercent: number
  /** Conta Asaas conectada (modo automático). A API key nunca volta para a tela. */
  asaas: { connected: boolean; sandbox: boolean; accountName: string | null } | null
}

/** O que o link público precisa saber antes da reserva para mostrar a cobrança. */
export interface PublicPixSettings {
  depositPercent: number
  /** true = o ArenaHub confere o Pix sozinho (Asaas); false = o cliente informa que pagou. */
  autoConfirm: boolean
}

/** Cobrança Pix mostrada ao cliente no fim da reserva pelo link público. */
export interface PixCharge {
  amount: number
  /** Pix copia e cola. */
  copyPaste: string
  /** QR Code do mesmo código, como imagem (data URL PNG). */
  qrCode: string
  /** Nome que o banco do cliente vai mostrar como recebedor. */
  receiverName: string
  /** Valor total da reserva e a porcentagem cobrada agora (amount = total × percent / 100). */
  total: number
  percent: number
}

/** Cobrança de um checkout, com o que o servidor precisa guardar (não vai para o cliente). */
export interface CheckoutCharge {
  charge: PixCharge
  provider: PixMode
  /** Modo ASAAS: id do QR Code no Asaas (é por ele que o pagamento é encontrado). */
  qrCodeId: string | null
}

function currentTenantId(): string {
  const tenantId = getTenantId()
  if (!tenantId) throw new ForbiddenError('Arena não identificada')
  return tenantId
}

type PixConfigRow = NonNullable<Awaited<ReturnType<typeof prisma.tenantPixConfig.findUnique>>>

function toView(row: PixConfigRow): PixConfigView {
  return {
    mode: row.mode === 'ASAAS' ? 'ASAAS' : 'STATIC',
    keyType: row.keyType as PixKeyType | '',
    key: row.pixKey,
    receiverName: row.receiverName,
    city: row.city,
    depositPercent: row.depositPercent,
    asaas: row.asaasApiKeyEnc
      ? { connected: true, sandbox: row.asaasSandbox, accountName: row.asaasAccountName }
      : null,
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100

/** O modo da configuração está pronto para cobrar? (chave no manual, conta conectada no automático) */
function isUsable(row: PixConfigRow): boolean {
  if (row.mode === 'ASAAS') return Boolean(row.asaasApiKeyEnc && row.asaasAddressKey)
  return Boolean(row.pixKey)
}

/** Configuração ativa do Pix no link público, ou null (opção desligada ou não configurada). */
async function activeConfig(tenantId: string): Promise<PixConfigRow | null> {
  const flags = await getFeatureFlags(tenantId)
  if (!flags.public_link_pix) return null
  const row = await prisma.tenantPixConfig.findUnique({ where: { tenantId } })
  return row && isUsable(row) ? row : null
}

export async function getPublicPixSettings(tenantId: string): Promise<PublicPixSettings | null> {
  const config = await activeConfig(tenantId)
  return config ? { depositPercent: config.depositPercent, autoConfirm: config.mode === 'ASAAS' } : null
}

export async function getPixConfig(): Promise<PixConfigView | null> {
  const row = await prisma.tenantPixConfig.findUnique({ where: { tenantId: currentTenantId() } })
  return row ? toView(row) : null
}

export async function savePixConfig(input: PixConfigInput): Promise<PixConfigView> {
  const tenantId = currentTenantId()
  const current = await prisma.tenantPixConfig.findUnique({ where: { tenantId } })

  if (input.mode === 'STATIC') {
    const pixKey = normalizePixKey(input.keyType, input.key)
    if (!pixKey) throw new BadRequestError('Chave Pix inválida para o tipo escolhido')
    const data = {
      mode: 'STATIC',
      keyType: input.keyType,
      pixKey,
      receiverName: input.receiverName,
      city: input.city,
      depositPercent: input.depositPercent,
    }
    // Gera um código de teste antes de salvar: se nome ou cidade não couberem no padrão, o erro aparece aqui.
    try {
      buildPixPayload({ key: pixKey, receiverName: data.receiverName, city: data.city, amount: 1 })
    } catch (err) {
      throw new BadRequestError((err as Error).message)
    }
    const row = await prisma.tenantPixConfig.upsert({ where: { tenantId }, create: { tenantId, ...data }, update: data })
    return toView(row)
  }

  // Automático (Asaas). Sem API key nova e com a mesma conta, só atualiza modo e porcentagem.
  const sameAccount = current?.asaasApiKeyEnc && current.asaasSandbox === input.sandbox
  if (!input.apiKey && !sameAccount) {
    throw new BadRequestError('Informe a API key da sua conta Asaas')
  }
  const connection = input.apiKey
    ? await asaasPix.connectAsaas(tenantId, input.apiKey, input.sandbox, current)
    : {}
  const data = { mode: 'ASAAS', depositPercent: input.depositPercent, ...connection }
  const row = await prisma.tenantPixConfig.upsert({ where: { tenantId }, create: { tenantId, ...data }, update: data })
  return toView(row)
}

export async function deletePixConfig(): Promise<void> {
  const tenantId = currentTenantId()
  const row = await prisma.tenantPixConfig.findUnique({ where: { tenantId } })
  if (row) await asaasPix.disconnectAsaas(row)
  await prisma.tenantPixConfig.deleteMany({ where: { tenantId } })
}

/** Credenciais do Asaas da arena (modo automático), para o checkout e o webhook. */
export async function getAsaasAccess(tenantId: string): Promise<{ creds: AsaasCredentials; row: PixConfigRow } | null> {
  const row = await prisma.tenantPixConfig.findUnique({ where: { tenantId } })
  if (!row) return null
  const creds = asaasPix.credentialsOf(row)
  return creds ? { creds, row } : null
}

async function staticCharge(config: PixConfigRow, bookingTotal: number, value: number, txid: string): Promise<PixCharge> {
  const copyPaste = buildPixPayload({
    key: config.pixKey,
    receiverName: config.receiverName,
    city: config.city,
    amount: value,
    txid,
  })
  const qrCode = await QRCode.toDataURL(copyPaste, { margin: 1, width: 320, errorCorrectionLevel: 'M' })
  return { amount: value, copyPaste, qrCode, receiverName: config.receiverName, total: bookingTotal, percent: config.depositPercent }
}

async function asaasCharge(
  config: PixConfigRow,
  bookingTotal: number,
  value: number,
  reference: string,
  expirationSeconds: number,
): Promise<{ charge: PixCharge; qrCodeId: string }> {
  const creds = asaasPix.credentialsOf(config)
  if (!creds || !config.asaasAddressKey) throw new BadRequestError('Pagamento pelo link público indisponível nesta arena')
  const qr = await createPixQrCode(creds, {
    addressKey: config.asaasAddressKey,
    value,
    description: 'Reserva de horário',
    expirationSeconds,
    externalReference: reference,
  })
  const qrCode = qr.encodedImage.startsWith('data:') ? qr.encodedImage : `data:image/png;base64,${qr.encodedImage}`
  return {
    charge: {
      amount: value,
      copyPaste: qr.payload,
      qrCode,
      receiverName: config.asaasAccountName ?? 'Arena',
      total: bookingTotal,
      percent: config.depositPercent,
    },
    qrCodeId: qr.id,
  }
}

/** Valor do sinal: a porcentagem configurada sobre o total, ou null se não há o que cobrar. */
function depositOf(config: PixConfigRow, total: number): { bookingTotal: number; value: number } | null {
  const bookingTotal = round2(total)
  if (!(bookingTotal > 0)) return null
  const value = round2((bookingTotal * config.depositPercent) / 100)
  return value > 0 ? { bookingTotal, value } : null
}

/**
 * Cobrança do checkout do link público (o horário fica seguro enquanto o cliente paga). No modo
 * automático o QR Code do Asaas expira junto com o prazo, então um Pix fora do prazo é recusado pelo
 * próprio banco. Devolve null quando a arena não cobra no link público.
 */
export async function createCheckoutCharge(
  tenantId: string,
  total: number,
  reference: string,
  txid: string,
  expirationSeconds: number,
): Promise<CheckoutCharge | null> {
  const config = await activeConfig(tenantId)
  if (!config) return null
  const deposit = depositOf(config, total)
  if (!deposit) return null

  if (config.mode === 'ASAAS') {
    const { charge, qrCodeId } = await asaasCharge(config, deposit.bookingTotal, deposit.value, reference, expirationSeconds)
    return { charge, provider: 'ASAAS', qrCodeId }
  }
  return { charge: await staticCharge(config, deposit.bookingTotal, deposit.value, txid), provider: 'STATIC', qrCodeId: null }
}

/** Apaga um QR Code do Asaas que não vai mais ser usado (cliente desistiu). Best-effort. */
export async function discardAsaasQrCode(tenantId: string, qrCodeId: string): Promise<void> {
  const access = await getAsaasAccess(tenantId).catch(() => null)
  if (access) await deletePixQrCode(access.creds, qrCodeId).catch(() => undefined)
}

/**
 * Pix (copia e cola + QR Code) do sinal de uma reserva já criada — hoje, a inscrição no rotativo. Não
 * tem confirmação automática: no modo Asaas o QR vale 24 h e o pagamento aparece na conta do dono.
 * Devolve null quando a arena não usa Pix no link público ou quando não há valor a cobrar. Chamado pelo
 * link público, sem usuário logado: recebe o tenantId.
 */
export async function buildPixCharge(
  tenantId: string,
  total: number,
  reference: string,
): Promise<PixCharge | null> {
  const config = await activeConfig(tenantId)
  if (!config) return null
  const deposit = depositOf(config, total)
  if (!deposit) return null

  if (config.mode === 'ASAAS') {
    return (await asaasCharge(config, deposit.bookingTotal, deposit.value, reference, 24 * 60 * 60)).charge
  }
  return staticCharge(config, deposit.bookingTotal, deposit.value, reference)
}

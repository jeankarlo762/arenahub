import QRCode from 'qrcode'
import { prisma } from '../../shared/config/database'
import { getTenantId } from '../../shared/config/tenant-context'
import { BadRequestError, ForbiddenError } from '../../shared/http/errors'
import { getFeatureFlags } from '../../services/feature-flags.service'
import { buildPixPayload } from './pix-payload'
import { normalizePixKey, type PixKeyType } from './pix-key'
import type { PixConfigInput } from './pix.schema'

export interface PixConfigView {
  keyType: PixKeyType
  key: string
  receiverName: string
  city: string
  depositPercent: number
  allowPayAtVenue: boolean
}

/** O que o link público precisa saber antes da reserva para mostrar a cobrança. */
export interface PublicPixSettings {
  depositPercent: number
  allowPayAtVenue: boolean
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

function currentTenantId(): string {
  const tenantId = getTenantId()
  if (!tenantId) throw new ForbiddenError('Arena não identificada')
  return tenantId
}

type PixConfigRow = {
  keyType: string; pixKey: string; receiverName: string; city: string; depositPercent: number; allowPayAtVenue: boolean
}

function toView(row: PixConfigRow): PixConfigView {
  return {
    keyType: row.keyType as PixKeyType,
    key: row.pixKey,
    receiverName: row.receiverName,
    city: row.city,
    depositPercent: row.depositPercent,
    allowPayAtVenue: row.allowPayAtVenue,
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100

/** Configuração ativa do Pix no link público, ou null (opção desligada ou sem chave). */
async function activeConfig(tenantId: string): Promise<PixConfigRow | null> {
  const flags = await getFeatureFlags(tenantId)
  if (!flags.public_link_pix) return null
  return prisma.tenantPixConfig.findUnique({ where: { tenantId } })
}

export async function getPublicPixSettings(tenantId: string): Promise<PublicPixSettings | null> {
  const config = await activeConfig(tenantId)
  return config ? { depositPercent: config.depositPercent, allowPayAtVenue: config.allowPayAtVenue } : null
}

export async function getPixConfig(): Promise<PixConfigView | null> {
  const row = await prisma.tenantPixConfig.findUnique({ where: { tenantId: currentTenantId() } })
  return row ? toView(row) : null
}

export async function savePixConfig(input: PixConfigInput): Promise<PixConfigView> {
  const tenantId = currentTenantId()
  const pixKey = normalizePixKey(input.keyType, input.key)
  if (!pixKey) throw new BadRequestError('Chave Pix inválida para o tipo escolhido')

  const data = {
    keyType: input.keyType,
    pixKey,
    receiverName: input.receiverName,
    city: input.city,
    depositPercent: input.depositPercent,
    allowPayAtVenue: input.allowPayAtVenue,
  }
  // Gera um código de teste antes de salvar: se nome ou cidade não couberem no padrão, o erro aparece aqui.
  try {
    buildPixPayload({ key: pixKey, receiverName: data.receiverName, city: data.city, amount: 1 })
  } catch (err) {
    throw new BadRequestError((err as Error).message)
  }

  const row = await prisma.tenantPixConfig.upsert({
    where: { tenantId },
    create: { tenantId, ...data },
    update: data,
  })
  return toView(row)
}

export async function deletePixConfig(): Promise<void> {
  await prisma.tenantPixConfig.deleteMany({ where: { tenantId: currentTenantId() } })
}

/**
 * Monta o Pix (copia e cola + QR Code) do sinal da reserva — a porcentagem configurada pela arena sobre
 * o valor total —, direto para a chave da arena. Devolve null quando a arena não usa Pix no link público
 * (opção desligada ou sem chave), quando não há valor a cobrar, ou quando o cliente escolheu pagar no
 * local e a arena permite. Chamado pelo link público, sem usuário logado: recebe o tenantId.
 */
export async function buildPixCharge(
  tenantId: string,
  total: number,
  reference: string,
  opts: { payAtVenue?: boolean } = {},
): Promise<PixCharge | null> {
  const bookingTotal = round2(total)
  if (!(bookingTotal > 0)) return null

  const config = await activeConfig(tenantId)
  if (!config) return null
  if (opts.payAtVenue && config.allowPayAtVenue) return null

  const value = round2((bookingTotal * config.depositPercent) / 100)
  if (!(value > 0)) return null

  const copyPaste = buildPixPayload({
    key: config.pixKey,
    receiverName: config.receiverName,
    city: config.city,
    amount: value,
    txid: reference,
  })
  const qrCode = await QRCode.toDataURL(copyPaste, { margin: 1, width: 320, errorCorrectionLevel: 'M' })
  return { amount: value, copyPaste, qrCode, receiverName: config.receiverName, total: bookingTotal, percent: config.depositPercent }
}

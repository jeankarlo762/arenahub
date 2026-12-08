import { Prisma } from '@prisma/client'
import { prisma, type Db } from '../../shared/config/database'

// Checkout do link público com Pix (model PublicCheckout): o cliente tem alguns minutos para pagar o Pix
// enquanto o horário fica seguro. Quando a reserva nasce depende do modo do Pix da arena:
// - STATIC: quando ele clica em "Pagamento realizado" (autodeclarado; o dono confere no extrato);
// - ASAAS: quando o Asaas confirma que o Pix caiu (webhook ou consulta à API).
// Este arquivo cuida só da persistência — validação de horário e criação das reservas ficam no link
// público (routes/public.routes.ts), que já faz isso para o envio em lote.

/** Tempo para pagar antes de o código Pix expirar. */
export const CHECKOUT_TTL_SECONDS = 300

/**
 * No modo Asaas o QR Code expira um pouco ANTES do horário ser liberado: um Pix aceito pelo banco no
 * último segundo ainda encontra o horário seguro quando o aviso do Asaas chega.
 */
export const ASAAS_QR_EXPIRATION_SECONDS = CHECKOUT_TTL_SECONDS - 30

export type CheckoutProvider = 'STATIC' | 'ASAAS'

export interface CheckoutSlot {
  courtId: string
  date: string // YYYY-MM-DD
  startTime: string
  endTime: string
}

const expiry = () => new Date(Date.now() + CHECKOUT_TTL_SECONDS * 1000)

/** Horários seguros por checkouts ainda dentro do prazo (de outros clientes), numa quadra e data. */
export async function listActiveHolds(
  db: Db,
  courtId: string,
  date: Date,
  exceptCheckoutId?: string,
): Promise<{ startTime: string; endTime: string }[]> {
  return db.publicCheckoutSlot.findMany({
    where: {
      courtId,
      date,
      checkout: { status: { in: ['PENDING', 'CONFIRMING'] }, expiresAt: { gt: new Date() } },
      ...(exceptCheckoutId ? { checkoutId: { not: exceptCheckoutId } } : {}),
    },
    select: { startTime: true, endTime: true },
  })
}

export async function createCheckout(
  tenantId: string,
  payload: unknown,
  total: number,
  slots: CheckoutSlot[],
  provider: CheckoutProvider,
) {
  // Limpeza preguiçosa: checkouts com mais de 1 dia que não foram pagos não servem para nada. Os pagos
  // (paymentId) ficam como registro do que o Asaas confirmou ou estornou.
  await prisma.publicCheckout.deleteMany({
    where: { createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) }, paymentId: null },
  })

  return prisma.publicCheckout.create({
    data: {
      tenantId,
      payload: payload as Prisma.InputJsonValue,
      total,
      provider,
      expiresAt: expiry(),
      slots: {
        create: slots.map((s) => ({ courtId: s.courtId, date: new Date(s.date + 'T00:00:00'), startTime: s.startTime, endTime: s.endTime })),
      },
    },
  })
}

/** Grava o valor cobrado e o QR Code do Asaas (se houver) da cobrança que o cliente recebeu. */
export async function attachCharge(id: string, amount: number, qrCodeId: string | null) {
  return prisma.publicCheckout.update({
    where: { id },
    data: { amount, ...(qrCodeId ? { pixQrCodeIds: { push: qrCodeId } } : {}) },
  })
}

export async function findCheckout(tenantId: string, id: string) {
  return prisma.publicCheckout.findFirst({ where: { id, tenantId } })
}

/** Checkout dono de um QR Code do Asaas (aviso do webhook). */
export async function findCheckoutByQrCode(tenantId: string, qrCodeId: string) {
  return prisma.publicCheckout.findFirst({ where: { tenantId, pixQrCodeIds: { has: qrCodeId } } })
}

/** Renova o prazo de um checkout ainda pendente ("Gerar novo código"). */
export async function renewCheckout(id: string) {
  return prisma.publicCheckout.update({ where: { id }, data: { expiresAt: expiry() } })
}

/**
 * Marca o checkout como "confirmando" — trava contra clique duplo em "Pagamento realizado" e contra o
 * webhook e a consulta do cliente chegando juntos. No modo Asaas também aceita um checkout cancelado ou
 * expirado: o cliente pagou, então o sistema ainda tenta reservar (ou estorna).
 * Devolve false se outro pedido já pegou (ou se ele já foi resolvido).
 */
export async function lockForConfirmation(id: string, opts: { allowCancelled?: boolean } = {}): Promise<boolean> {
  const statuses = opts.allowCancelled ? ['PENDING', 'CANCELLED'] : ['PENDING']
  const { count } = await prisma.publicCheckout.updateMany({ where: { id, status: { in: statuses } }, data: { status: 'CONFIRMING' } })
  return count === 1
}

/** Pix confirmado pelo Asaas: grava a cobrança que pagou (antes de criar as reservas). */
export async function markPaid(id: string, paymentId: string) {
  await prisma.publicCheckout.update({ where: { id }, data: { paymentId, paidAt: new Date() } })
}

export async function finishConfirmation(id: string, result: unknown) {
  await prisma.publicCheckout.update({ where: { id }, data: { status: 'CONFIRMED', result: result as Prisma.InputJsonValue } })
}

/** Pago, mas sem horário livre: o Pix foi estornado (ou o estorno falhou e o dono precisa devolver). */
export async function finishWithRefund(id: string, refunded: boolean, message: string) {
  await prisma.publicCheckout.update({
    where: { id },
    data: { status: refunded ? 'REFUNDED' : 'REFUND_FAILED', result: { message } as Prisma.InputJsonValue },
  })
}

/** Volta para pendente quando a confirmação falhou (ex.: horário tomado), para o cliente tentar de novo. */
export async function releaseConfirmation(id: string) {
  await prisma.publicCheckout.updateMany({ where: { id, status: 'CONFIRMING' }, data: { status: 'PENDING' } })
}

/** Cliente fechou o pagamento: libera os horários na hora, sem esperar o prazo. */
export async function cancelCheckout(tenantId: string, id: string) {
  const checkout = await prisma.publicCheckout.findFirst({ where: { id, tenantId, status: 'PENDING' }, select: { pixQrCodeIds: true } })
  if (!checkout) return null
  await prisma.publicCheckout.updateMany({ where: { id, tenantId, status: 'PENDING' }, data: { status: 'CANCELLED' } })
  return checkout
}

export { checkoutTxid } from './pix-payload'

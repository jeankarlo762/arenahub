import { Prisma } from '@prisma/client'
import { prisma, type Db } from '../../shared/config/database'

// Checkout do link público com Pix (model PublicCheckout): o cliente tem 2 minutos para pagar o Pix
// enquanto o horário fica seguro; a reserva só nasce quando ele clica em "Pagamento realizado".
// Este arquivo cuida só da persistência — validação de horário e criação das reservas ficam no link
// público (routes/public.routes.ts), que já faz isso para o envio em lote.

/** Tempo para pagar antes de o código Pix expirar. */
export const CHECKOUT_TTL_SECONDS = 120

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

export async function createCheckout(tenantId: string, payload: unknown, total: number, slots: CheckoutSlot[]) {
  // Limpeza preguiçosa: checkouts com mais de 1 dia não servem para nada.
  await prisma.publicCheckout.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } } })

  return prisma.publicCheckout.create({
    data: {
      tenantId,
      payload: payload as Prisma.InputJsonValue,
      total,
      expiresAt: expiry(),
      slots: {
        create: slots.map((s) => ({ courtId: s.courtId, date: new Date(s.date + 'T00:00:00'), startTime: s.startTime, endTime: s.endTime })),
      },
    },
  })
}

export async function findCheckout(tenantId: string, id: string) {
  return prisma.publicCheckout.findFirst({ where: { id, tenantId } })
}

/** Renova o prazo de um checkout ainda pendente ("Gerar novo código"). */
export async function renewCheckout(id: string) {
  return prisma.publicCheckout.update({ where: { id }, data: { expiresAt: expiry() } })
}

/**
 * Marca o checkout como "confirmando" — trava contra clique duplo em "Pagamento realizado".
 * Devolve false se outro pedido já pegou (ou se ele não está mais pendente).
 */
export async function lockForConfirmation(id: string): Promise<boolean> {
  const { count } = await prisma.publicCheckout.updateMany({ where: { id, status: 'PENDING' }, data: { status: 'CONFIRMING' } })
  return count === 1
}

export async function finishConfirmation(id: string, result: unknown) {
  await prisma.publicCheckout.update({ where: { id }, data: { status: 'CONFIRMED', result: result as Prisma.InputJsonValue } })
}

/** Volta para pendente quando a confirmação falhou (ex.: horário tomado), para o cliente tentar de novo. */
export async function releaseConfirmation(id: string) {
  await prisma.publicCheckout.updateMany({ where: { id, status: 'CONFIRMING' }, data: { status: 'PENDING' } })
}

/** Cliente fechou o pagamento: libera os horários na hora, sem esperar o prazo. */
export async function cancelCheckout(tenantId: string, id: string) {
  await prisma.publicCheckout.updateMany({ where: { id, tenantId, status: 'PENDING' }, data: { status: 'CANCELLED' } })
}

export { checkoutTxid } from './pix-payload'

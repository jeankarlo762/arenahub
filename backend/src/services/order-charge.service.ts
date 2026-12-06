import { prisma } from '../shared/config/database'
import { createServiceOrder } from './bar.service'

// ─── Cobrança de quadra na comanda ───────────────────────────────────────────
// Regra única para agendamento comum, rateio e rotativo: o valor da quadra (ou
// da vaga) é lançado como cobrança de serviço (BarOrder.serviceAmount) numa
// comanda, junto do consumo do bar.
//  - Cliente com comanda ABERTA: a cobrança entra nela (unifica com o bar).
//  - Senão: abre uma comanda nova só com a cobrança.
//  - Cancelou/saiu: a cobrança sai da comanda (ver releaseCharge).

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0]
const toCents = (v: number) => Math.round(v * 100)

// Uma comanda pode cobrar mais de um horário (o cliente agendou dois): os
// rótulos ficam juntos, separados por " + ".
const LABEL_SEP = ' + '
export function joinServiceLabel(current: string | null, label: string): string {
  return current ? `${current}${LABEL_SEP}${label}` : label
}
export function removeServiceLabel(current: string | null, label: string): string | null {
  const parts = (current ?? '').split(LABEL_SEP).filter(Boolean)
  const i = parts.indexOf(label)
  if (i >= 0) parts.splice(i, 1)
  return parts.length ? parts.join(LABEL_SEP) : null
}

// O que fazer com a comanda quando o horário é cancelado / a pessoa sai:
//  - 'cancel': só tinha essa cobrança e nada foi pago → cancela a comanda;
//  - 'remove': tem consumo ou outra cobrança → tira só essa cobrança (se o que já foi pago couber no que sobra);
//  - 'keep':   já recebeu mais do que sobraria → fica para o dono resolver na comanda.
export function courtChargeRemoval(
  order: { serviceCents: number; totalCents: number; paidCents: number; itemCount: number },
  priceCents: number,
): 'cancel' | 'remove' | 'keep' {
  if (order.serviceCents < priceCents) return 'keep' // a cobrança não está (inteira) nesta comanda
  // Só a cobrança, nada recebido (com ou sem acréscimo/desconto): cancela a comanda.
  if (order.itemCount === 0 && order.serviceCents === priceCents && order.paidCents === 0) return 'cancel'
  return order.paidCents <= order.totalCents - priceCents ? 'remove' : 'keep'
}

export interface ChargeInput {
  clientId: string | null
  customerName: string
  amount: number
  label: string
  notes?: string | null
  /** Grava o vínculo (orderId) no agendamento/participante SÓ se ainda estiver vazio; devolve quantas linhas mudou. */
  claim: (tx: Tx, orderId: string) => Promise<{ count: number }>
}

/**
 * Lança a cobrança numa comanda: na comanda aberta do cliente, se houver, ou numa nova.
 * Roda no contexto da arena/unidade (tenantStore) de quem chama. Devolve o id da comanda,
 * ou null se outra execução já tinha feito o vínculo.
 */
export async function chargeIntoOrder(input: ChargeInput): Promise<string | null> {
  if (input.clientId) {
    const existing = await prisma.barOrder.findFirst({
      where: { clientId: input.clientId, status: 'OPEN' },
      orderBy: { createdAt: 'desc' },
      select: { id: true, serviceLabel: true },
    })
    if (existing) {
      const r = await prisma.$transaction(async (tx) => {
        if ((await input.claim(tx, existing.id)).count === 0) return 'claimed-before' as const
        const upd = await tx.barOrder.updateMany({
          where: { id: existing.id, status: 'OPEN' },
          data: { serviceAmount: { increment: input.amount }, total: { increment: input.amount }, serviceLabel: joinServiceLabel(existing.serviceLabel, input.label) },
        })
        if (upd.count === 0) throw new Error('ORDER_NOT_OPEN')
        return 'charged' as const
      }).catch((e) => {
        if (e instanceof Error && e.message === 'ORDER_NOT_OPEN') return 'closed' as const // fechou nesse meio tempo: abre nova
        throw e
      })
      if (r === 'charged') return existing.id
      if (r === 'claimed-before') return null
    }
  }

  const order = await createServiceOrder({
    customerName: input.customerName,
    clientId: input.clientId,
    serviceAmount: input.amount,
    serviceLabel: input.label,
    notes: input.notes ?? null,
  })
  const claimed = await prisma.$transaction((tx) => input.claim(tx, order.id))
  // Outra execução fez o vínculo antes: descarta a comanda duplicada.
  if (claimed.count === 0) {
    await prisma.barOrder.update({ where: { id: order.id }, data: { status: 'CANCELLED' } })
    return null
  }
  return order.id
}

/**
 * Tira a cobrança da comanda (horário cancelado, pessoa saiu). Devolve true quando a
 * cobrança saiu (comanda cancelada ou só o valor removido) — aí quem chama solta o vínculo.
 */
export async function releaseCharge(orderId: string, amount: number, label: string): Promise<boolean> {
  const order = await prisma.barOrder.findFirst({
    where: { id: orderId, status: 'OPEN' },
    select: { id: true, serviceAmount: true, serviceLabel: true, total: true, paidAmount: true, _count: { select: { items: true } } },
  })
  if (!order) return false
  const price = toCents(amount)
  const action = courtChargeRemoval(
    { serviceCents: toCents(Number(order.serviceAmount)), totalCents: toCents(Number(order.total)), paidCents: toCents(Number(order.paidAmount)), itemCount: order._count.items },
    price,
  )
  if (action === 'keep') return false
  const upd = await prisma.barOrder.updateMany({
    where: { id: order.id, status: 'OPEN' },
    data: action === 'cancel'
      ? { status: 'CANCELLED' }
      : { serviceAmount: { decrement: price / 100 }, total: { decrement: price / 100 }, serviceLabel: removeServiceLabel(order.serviceLabel, label) },
  })
  return upd.count > 0
}

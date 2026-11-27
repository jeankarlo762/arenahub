import { describe, it, expect, vi, beforeEach } from 'vitest'

// Prisma em memória, só com o que o rateio usa.
const db = vi.hoisted(() => ({
  booking: null as null | Record<string, unknown>,
  orders: [] as { id: string; status: string; paidAmount: number }[],
  created: [] as { name: string; price: number }[],
}))

vi.mock('../shared/config/database', () => {
  const prisma = {
    booking: {
      findUnique: vi.fn(async () => db.booking && { ...db.booking, participants: [...(db.booking.participants as unknown[])] }),
      updateMany: vi.fn(async () => { if (db.booking) db.booking.orderId = null; return { count: 1 } }),
    },
    bookingParticipant: {
      updateMany: vi.fn(async () => ({ count: 0 })),
      deleteMany: vi.fn(async () => ({ count: 0 })),
      create: vi.fn(async ({ data }: { data: { name: string; price: number } }) => { db.created.push({ name: data.name, price: data.price }); return data }),
    },
    barOrder: {
      findMany: vi.fn(async ({ where }: { where: { id: { in: string[] } } }) => db.orders.filter((o) => where.id.in.includes(o.id))),
      count: vi.fn(async () => 0),
    },
    $transaction: vi.fn(async (arg: unknown) => (typeof arg === 'function' ? arg(prisma) : Promise.all(arg as Promise<unknown>[]))),
  }
  return { prisma }
})
vi.mock('../shared/config/tenant-context', () => ({ tenantStore: { run: (_: unknown, fn: () => unknown) => fn() } }))
vi.mock('./client.service', () => ({ findOrCreateClientByPhone: vi.fn(async () => null) }))
vi.mock('./rotating.service', () => ({ openOrdersForSession: vi.fn(), rotatingLabel: vi.fn(), todayInBrazil: () => '2026-11-27' }))
const charge = vi.hoisted(() => ({ release: vi.fn(async () => true), charge: vi.fn(async () => 'nova') }))
vi.mock('./order-charge.service', () => ({ releaseCharge: charge.release, chargeIntoOrder: charge.charge }))

import { setBookingSplit, splitBlockReason } from './booking-order.service'

const people = Array.from({ length: 8 }, (_, i) => ({ name: `Pessoa ${i + 1}` }))

function booking(over: Record<string, unknown> = {}) {
  return {
    id: 'b1', tenantId: 't1', unitId: null, rotating: false, source: 'MANUAL', status: 'CONFIRMED',
    payment: null, orderId: 'o1', clientId: null, customerName: 'Jean', totalPrice: 70,
    date: new Date('2026-11-27T00:00:00Z'), startTime: '19:00', endTime: '20:00',
    court: { name: 'Quadra 1' }, participants: [], ...over,
  }
}

describe('splitBlockReason', () => {
  it('comanda aberta sem pagamento não bloqueia', () => {
    expect(splitBlockReason([])).toBeNull()
    expect(splitBlockReason([{ status: 'OPEN', paidAmount: 0 }])).toBeNull()
  })
  it('bloqueia com pagamento registrado na comanda', () => {
    expect(splitBlockReason([{ status: 'OPEN', paidAmount: 10 }])).toMatch(/pagamento/)
  })
  it('bloqueia com a comanda fechada', () => {
    expect(splitBlockReason([{ status: 'OPEN', paidAmount: 0 }, { status: 'CLOSED', paidAmount: 0 }])).toMatch(/fechada/)
  })
})

describe('setBookingSplit com a comanda da quadra já aberta', () => {
  beforeEach(() => {
    db.created = []
    db.orders = [{ id: 'o1', status: 'OPEN', paidAmount: 0 }]
    db.booking = booking()
    vi.clearAllMocks()
  })

  it('divide R$ 70 em 8 (R$ 8,75 cada): tira a quadra da comanda única e abre a de cada pessoa', async () => {
    await setBookingSplit('b1', people)
    expect(charge.release).toHaveBeenCalledWith('o1', 70, 'Quadra · Quadra 1 · 19:00–20:00')
    expect(db.created).toHaveLength(8)
    expect(db.created.every((p) => p.price === 8.75)).toBe(true)
    expect(charge.charge).toHaveBeenCalled()
  })

  it('soma das partes bate com o total quando não fecha redondo', async () => {
    db.booking = booking({ totalPrice: 100 })
    await setBookingSplit('b1', people.slice(0, 3))
    expect(db.created.map((p) => p.price)).toEqual([33.34, 33.33, 33.33])
  })

  it('bloqueia se a comanda já tem pagamento', async () => {
    db.orders = [{ id: 'o1', status: 'OPEN', paidAmount: 20 }]
    await expect(setBookingSplit('b1', people)).rejects.toMatchObject({ statusCode: 409, message: expect.stringMatching(/pagamento/) })
    expect(charge.release).not.toHaveBeenCalled()
    expect(db.created).toHaveLength(0)
  })

  it('bloqueia se a comanda está fechada', async () => {
    db.orders = [{ id: 'o1', status: 'CLOSED', paidAmount: 0 }]
    await expect(setBookingSplit('b1', people)).rejects.toMatchObject({ statusCode: 409, message: expect.stringMatching(/fechada/) })
    expect(db.created).toHaveLength(0)
  })

  it('refaz uma divisão já salva com as comandas das pessoas abertas (8 → 5 pessoas)', async () => {
    db.orders = [{ id: 'p1', status: 'OPEN', paidAmount: 0 }, { id: 'p2', status: 'OPEN', paidAmount: 0 }]
    db.booking = booking({
      orderId: null,
      participants: [{ id: 'x1', orderId: 'p1', price: 35 }, { id: 'x2', orderId: 'p2', price: 35 }],
    })
    await setBookingSplit('b1', people.slice(0, 5))
    expect(charge.release).toHaveBeenCalledTimes(2)
    expect(db.created.map((p) => p.price)).toEqual([14, 14, 14, 14, 14])
  })

  it('refaz a divisão bloqueia se a comanda de alguma pessoa já recebeu', async () => {
    db.orders = [{ id: 'p1', status: 'OPEN', paidAmount: 0 }, { id: 'p2', status: 'OPEN', paidAmount: 35 }]
    db.booking = booking({ orderId: null, participants: [{ id: 'x1', orderId: 'p1', price: 35 }, { id: 'x2', orderId: 'p2', price: 35 }] })
    await expect(setBookingSplit('b1', people.slice(0, 3))).rejects.toMatchObject({ statusCode: 409 })
  })
})

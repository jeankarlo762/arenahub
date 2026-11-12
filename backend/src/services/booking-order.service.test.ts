import { describe, it, expect } from 'vitest'
import { splitShares } from './booking-order.service'
import { joinServiceLabel, removeServiceLabel, courtChargeRemoval } from './order-charge.service'

describe('rótulo da cobrança de quadra na comanda', () => {
  it('junta horários na mesma comanda e remove só o do agendamento cancelado', () => {
    const a = 'Quadra · Quadra 1 · 21:00–22:00'
    const b = 'Quadra · Quadra 2 · 22:00–23:00'
    expect(joinServiceLabel(null, a)).toBe(a)
    const both = joinServiceLabel(a, b)
    expect(both).toBe(`${a} + ${b}`)
    expect(removeServiceLabel(both, a)).toBe(b)
    expect(removeServiceLabel(a, a)).toBeNull()
    expect(removeServiceLabel('Vaga no rotativo', a)).toBe('Vaga no rotativo')
  })
})

describe('courtChargeRemoval: agendamento cancelado com a quadra na comanda', () => {
  const order = (o: Partial<{ serviceCents: number; totalCents: number; paidCents: number; itemCount: number }>) =>
    ({ serviceCents: 6000, totalCents: 6000, paidCents: 0, itemCount: 0, ...o })

  it('comanda só com a quadra e nada pago é cancelada (mesmo com desconto)', () => {
    expect(courtChargeRemoval(order({}), 6000)).toBe('cancel')
    expect(courtChargeRemoval(order({ totalCents: 5000 }), 6000)).toBe('cancel')
  })
  it('comanda do bar com a quadra: tira só a quadra e mantém o consumo', () => {
    expect(courtChargeRemoval(order({ totalCents: 9000, itemCount: 2 }), 6000)).toBe('remove')
    expect(courtChargeRemoval(order({ totalCents: 9000, itemCount: 2, paidCents: 3000 }), 6000)).toBe('remove')
  })
  it('já recebeu mais do que sobraria: fica para o dono resolver', () => {
    expect(courtChargeRemoval(order({ totalCents: 9000, itemCount: 2, paidCents: 9000 }), 6000)).toBe('keep')
    expect(courtChargeRemoval(order({ paidCents: 6000 }), 6000)).toBe('keep')
  })
  it('a quadra não está nesta comanda: não mexe', () => {
    expect(courtChargeRemoval(order({ serviceCents: 0, totalCents: 3000, itemCount: 1 }), 6000)).toBe('keep')
  })
})

describe('splitShares', () => {
  it('divide igualmente quando fecha redondo', () => {
    expect(splitShares(12000, 4)).toEqual([3000, 3000, 3000, 3000])
  })

  it('distribui os centavos que sobram para as primeiras pessoas', () => {
    expect(splitShares(10000, 3)).toEqual([3334, 3333, 3333])
  })

  it('a soma das partes é sempre o total', () => {
    for (const [total, n] of [[9999, 7], [1, 3], [15050, 6]] as const) {
      expect(splitShares(total, n).reduce((a, b) => a + b, 0)).toBe(total)
    }
  })

  it('sem pessoas não há partes', () => {
    expect(splitShares(1000, 0)).toEqual([])
  })
})

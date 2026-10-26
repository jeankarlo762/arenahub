import { describe, it, expect } from 'vitest'
import { applyAdjustment, closingPaymentMethod, remainingCents, toCents } from './order-payment'

describe('remainingCents', () => {
  it('calcula o saldo em aberto e nunca fica negativo', () => {
    expect(remainingCents(toCents(80), toCents(30))).toBe(5000)
    expect(remainingCents(toCents(80), toCents(90))).toBe(0)
  })

  it('não erra centavos de soma em ponto flutuante', () => {
    expect(remainingCents(toCents(0.3), toCents(0.1) + toCents(0.2))).toBe(0)
  })
})

describe('closingPaymentMethod', () => {
  it('usa a forma única quando todos os recebimentos foram iguais', () => {
    expect(closingPaymentMethod(['PIX', 'PIX'])).toBe('PIX')
  })

  it('marca MIXED quando houve mais de uma forma', () => {
    expect(closingPaymentMethod(['PIX', 'CASH'])).toBe('MIXED')
  })

  it('retorna null sem recebimentos', () => {
    expect(closingPaymentMethod([])).toBeNull()
  })
})

describe('applyAdjustment', () => {
  it('aplica desconto trocando o ajuste anterior', () => {
    // itens R$100 + acréscimo R$10 = 110; troca por desconto de R$15 → 85
    expect(applyAdjustment(11000, 1000, -1500, 0)).toEqual({ totalCents: 8500 })
  })

  it('recusa desconto maior que a comanda', () => {
    expect(applyAdjustment(5000, 0, -6000, 0)).toHaveProperty('error')
  })

  it('recusa valor final abaixo do que já foi recebido', () => {
    expect(applyAdjustment(10000, 0, -3000, 8000)).toHaveProperty('error')
  })
})

import { describe, it, expect } from 'vitest'
import { allocateServiceCents } from './bar-receipts.service'

describe('allocateServiceCents — recebimento paga primeiro a vaga do rotativo, depois o bar', () => {
  it('comanda com vaga R$20 + R$15 de bar paga de uma vez: 20 vai pra quadra', () => {
    expect(allocateServiceCents(2000, 0, 3500)).toBe(2000)
  })

  it('pagamento parcial menor que a vaga vai todo pra quadra', () => {
    expect(allocateServiceCents(2000, 0, 1000)).toBe(1000)
  })

  it('segundo pagamento completa a vaga e o resto é bar', () => {
    // já recebeu 10 dos 20 da vaga; agora paga 25 → 10 quadra, 15 bar
    expect(allocateServiceCents(2000, 1000, 2500)).toBe(1000)
  })

  it('depois da vaga quitada, tudo é bar', () => {
    expect(allocateServiceCents(2000, 2000, 1500)).toBe(0)
  })

  it('comanda sem serviço é só bar', () => {
    expect(allocateServiceCents(0, 0, 4000)).toBe(0)
  })
})

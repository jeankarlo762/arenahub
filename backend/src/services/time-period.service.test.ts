import { describe, it, expect } from 'vitest'
import { resolveSlotPricing, resolveBookingPricing, TimePeriodDTO } from './time-period.service'

const COURT = { id: 'court-1', pricePerSlot: 50, slotMinutes: 30 }
const DAY = 3 // quarta-feira

function period(overrides: Partial<TimePeriodDTO> = {}): TimePeriodDTO {
  return {
    id: 'period-1',
    courtId: null,
    label: 'Faixa nobre',
    weekdays: [],
    startTime: '19:00',
    endTime: '21:00',
    premium: true,
    price: 200,
    promoPrice: null,
    promoLabel: null,
    active: true,
    ...overrides,
  }
}

// Preço individual por horário de início (Configurações → Horários) — cada
// slot de 30min com seu próprio valor, igual ao cenário descrito pelo dono.
const SLOT_OVERRIDES = { '19:00': 60, '19:30': 70, '20:00': 80, '20:30': 90 }

describe('resolveSlotPricing — horário individual nunca usa a faixa mais larga', () => {
  it('mantém o preço próprio de cada slot de 30min mesmo dentro de uma faixa de 2h', () => {
    const periods = [period()]
    for (const [startTime, expectedPrice] of Object.entries(SLOT_OVERRIDES)) {
      const endMin = (() => {
        const [h, m] = startTime.split(':').map(Number)
        const total = h * 60 + m + 30
        return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
      })()
      const pricing = resolveSlotPricing(periods, COURT, DAY, startTime, endMin, SLOT_OVERRIDES)
      expect(pricing.price).toBe(expectedPrice)
      expect(pricing.periodId).toBeNull()
    }
  })

  it('aplica a faixa a um slot individual só quando ela é do mesmo tamanho do slot (match exato)', () => {
    const narrowPeriod = period({ startTime: '19:00', endTime: '19:30', price: 120 })
    const pricing = resolveSlotPricing([narrowPeriod], COURT, DAY, '19:00', '19:30', SLOT_OVERRIDES)
    expect(pricing.price).toBe(120)
    expect(pricing.periodId).toBe('period-1')
  })
})

describe('resolveBookingPricing — faixa só vira preço fechado no match exato do intervalo inteiro', () => {
  it('soma os preços individuais quando a reserva não cobre o intervalo inteiro da faixa', () => {
    const periods = [period()]
    const pricing = resolveBookingPricing(periods, COURT, DAY, '19:00', '20:00', undefined, SLOT_OVERRIDES)
    expect(pricing.totalPrice).toBe(60 + 70) // 19:00 + 19:30, soma individual
    expect(pricing.periodLabel).toBeNull()
  })

  it('cobra o valor fechado da faixa quando a reserva cobre exatamente 19:00–21:00', () => {
    const periods = [period()]
    const pricing = resolveBookingPricing(periods, COURT, DAY, '19:00', '21:00', undefined, SLOT_OVERRIDES)
    expect(pricing.totalPrice).toBe(200) // valor da faixa, não a soma (60+70+80+90=300)
    expect(pricing.premium).toBe(true)
    expect(pricing.periodLabel).toBe('Faixa nobre')
  })

  it('usa o valor promocional da faixa no match exato quando definido', () => {
    const periods = [period({ promoPrice: 150 })]
    const pricing = resolveBookingPricing(periods, COURT, DAY, '19:00', '21:00', undefined, SLOT_OVERRIDES)
    expect(pricing.totalPrice).toBe(150)
  })

  it('cai na soma individual como base quando a faixa não define preço próprio (só promoção)', () => {
    const periods = [period({ price: null, promoPrice: null })]
    const pricing = resolveBookingPricing(periods, COURT, DAY, '19:00', '21:00', undefined, SLOT_OVERRIDES)
    expect(pricing.totalPrice).toBe(60 + 70 + 80 + 90)
  })

  it('não aplica a faixa fora do dia da semana configurado', () => {
    const periods = [period({ weekdays: [0, 6] })] // só fim de semana
    const pricing = resolveBookingPricing(periods, COURT, DAY, '19:00', '21:00', undefined, SLOT_OVERRIDES)
    expect(pricing.totalPrice).toBe(60 + 70 + 80 + 90)
    expect(pricing.periodLabel).toBeNull()
  })

  it('uma seleção maior que a faixa (18:30–21:30) não bate exato e usa preço individual', () => {
    const periods = [period()]
    const overrides = { ...SLOT_OVERRIDES, '18:30': 55, '21:00': 95 }
    const pricing = resolveBookingPricing(periods, COURT, DAY, '18:30', '21:30', undefined, overrides)
    expect(pricing.totalPrice).toBe(55 + 60 + 70 + 80 + 90 + 95)
    expect(pricing.periodLabel).toBeNull()
  })
})

import { describe, it, expect } from 'vitest'
import { resolveSlotPricing, resolveBookingPricing, applyShiftPromo, TimePeriodDTO } from './time-period.service'
import { ShiftDTO } from './shift.service'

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

function shift(overrides: Partial<ShiftDTO> = {}): ShiftDTO {
  return {
    key: 'NOITE',
    name: 'Noite',
    startTime: '18:00',
    endTime: '23:00',
    active: true,
    premium: false,
    price: 100,
    promoPrice: 80,
    promoLabel: 'Promo da noite',
    bufferMinutes: 0,
    sortOrder: 0,
    intervalMinutes: null,
    rotating: false,
    capacity: null,
    ...overrides,
  }
}

describe('applyShiftPromo — só prevalece com EXATAMENTE 2 horários selecionados no turno', () => {
  // shiftPromoPrice é o valor TOTAL do combo de 2 horários (80), não o preço
  // de um horário só — cada slot recebe metade (40) pra soma fechar em 80.
  const basePricing = {
    price: 100, basePrice: 100, premium: false, promo: false, promoLabel: null,
    periodLabel: null, periodId: null, shiftKey: 'NOITE', shiftName: 'Noite', shiftPromoPrice: 80, shiftPromoLabel: 'Promo da noite',
  }

  it('não aplica a promoção com 1 horário selecionado no turno', () => {
    expect(applyShiftPromo(basePricing, 1).price).toBe(100)
  })

  it('aplica a promoção do turno com exatamente 2 horários selecionados nele (metade do combo por slot)', () => {
    const result = applyShiftPromo(basePricing, 2)
    expect(result.price).toBe(40)
    expect(result.promo).toBe(true)
    expect(result.promoLabel).toBe('Promo da noite')
  })

  it('não aplica a promoção com 3+ horários selecionados no turno', () => {
    expect(applyShiftPromo(basePricing, 3).price).toBe(100)
  })

  it('não faz nada quando uma Faixa já resolveu o preço (shiftKey null)', () => {
    const withPeriod = { ...basePricing, shiftKey: null }
    expect(applyShiftPromo(withPeriod, 2).price).toBe(100)
  })

  it('não aplica quando o combo custa igual ou mais que 2 horários no preço normal', () => {
    const noDiscount = { ...basePricing, shiftPromoPrice: 200 } // 200 >= 100*2
    expect(applyShiftPromo(noDiscount, 2).price).toBe(100)
  })
})

describe('resolveBookingPricing com turnos — a promoção só vale pra reserva de EXATAMENTE 2 horários no mesmo turno', () => {
  it('usa o preço normal do turno com 1 horário só', () => {
    const pricing = resolveBookingPricing([], { ...COURT, slotMinutes: 60 }, DAY, '19:00', '20:00', undefined, undefined, [shift()])
    expect(pricing.totalPrice).toBe(100)
  })

  it('usa a promoção do turno quando a reserva cobre exatamente 2 horários dentro dele (total fecha no combo configurado)', () => {
    const pricing = resolveBookingPricing([], { ...COURT, slotMinutes: 60 }, DAY, '19:00', '21:00', undefined, undefined, [shift()])
    expect(pricing.totalPrice).toBe(80) // 40 + 40 = valor total do combo, não 80+80
  })

  it('volta ao preço normal quando a reserva cobre 3 horários do turno', () => {
    const pricing = resolveBookingPricing([], { ...COURT, slotMinutes: 60 }, DAY, '19:00', '22:00', undefined, undefined, [shift({ endTime: '23:00' })])
    expect(pricing.totalPrice).toBe(100 + 100 + 100)
  })

  it('uma Faixa exata continua tendo prioridade sobre o turno', () => {
    const periods = [period({ startTime: '19:00', endTime: '21:00', price: 300, promoPrice: null })]
    const pricing = resolveBookingPricing(periods, { ...COURT, slotMinutes: 60 }, DAY, '19:00', '21:00', undefined, undefined, [shift()])
    expect(pricing.totalPrice).toBe(300)
  })

  it('shiftCountOverride substitui a contagem natural (uso do envio em lote público)', () => {
    // Corpo de UM horário só, mas o chamador (lote) sabe que há outro no mesmo turno.
    const pricing = resolveBookingPricing([], { ...COURT, slotMinutes: 60 }, DAY, '19:00', '20:00', undefined, undefined, [shift()], 2)
    expect(pricing.totalPrice).toBe(40) // metade do combo (80) — o outro horário do lote soma a outra metade
  })

  it('shiftCountOverride como mapa por turno: reserva juntando 2 horários seguidos fecha no combo', () => {
    // O link público junta 19:00 e 20:00 numa reserva só (19:00–21:00).
    const s = shift()
    const pricing = resolveBookingPricing([], { ...COURT, slotMinutes: 60 }, DAY, '19:00', '21:00', undefined, undefined, [s], { [s.key]: 2 })
    expect(pricing.totalPrice).toBe(80)
  })

  it('shiftCountOverride como mapa: turno ausente do mapa conta 0 (preço normal)', () => {
    const pricing = resolveBookingPricing([], { ...COURT, slotMinutes: 60 }, DAY, '19:00', '21:00', undefined, undefined, [shift()], {})
    expect(pricing.totalPrice).toBe(200)
  })
})

describe('resolveBookingPricing — cobrança proporcional (adicional de horário)', () => {
  const HOUR_COURT = { id: 'court-1', pricePerSlot: 100, slotMinutes: 60 }

  it('1h30 numa quadra de 1h a R$100 cobra R$150 (adicional de 30 min = metade)', () => {
    const pricing = resolveBookingPricing([], HOUR_COURT, DAY, '10:00', '11:30')
    expect(pricing.totalPrice).toBe(150)
  })

  it('2h cheias continuam cobrando 2 horários inteiros', () => {
    const pricing = resolveBookingPricing([], HOUR_COURT, DAY, '10:00', '12:00')
    expect(pricing.totalPrice).toBe(200)
  })

  it('reserva que atravessa a borda de faixa paga cada parte pelo preço da sua faixa', () => {
    const tarde = shift({ key: 'tarde', name: 'Tarde', startTime: '12:00', endTime: '18:00', price: 100, promoPrice: null })
    const nobre = shift({ key: 'nobre', name: 'Horário nobre', startTime: '18:00', endTime: '21:00', price: 140, promoPrice: null })
    const pricing = resolveBookingPricing([], HOUR_COURT, DAY, '17:30', '18:30', undefined, undefined, [tarde, nobre])
    expect(pricing.totalPrice).toBe(50 + 70) // 30 min da Tarde + 30 min do nobre
  })

  it('adicional dentro da faixa usa o preço da faixa, não o padrão da quadra', () => {
    const nobre = shift({ key: 'nobre', startTime: '18:00', endTime: '21:00', price: 120, promoPrice: null })
    const pricing = resolveBookingPricing([], HOUR_COURT, DAY, '18:00', '19:30', undefined, undefined, [nobre])
    expect(pricing.totalPrice).toBe(180)
  })
})

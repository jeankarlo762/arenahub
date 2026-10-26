import { describe, it, expect } from 'vitest'
import { generateShiftSlots, nextShiftBoundaryAfter, overlapsRotating, ShiftDTO } from './shift.service'

function band(overrides: Partial<ShiftDTO> = {}): ShiftDTO {
  return {
    key: 'b',
    name: 'Faixa',
    startTime: '18:00',
    endTime: '21:00',
    active: true,
    premium: false,
    price: null,
    promoPrice: null,
    promoLabel: null,
    bufferMinutes: 0,
    sortOrder: 0,
    intervalMinutes: null,
    rotating: false,
    capacity: null,
    ...overrides,
  }
}

describe('generateShiftSlots — horários faixa a faixa, cada uma com o próprio intervalo', () => {
  it('usa o intervalo de 30 min da faixa mesmo com reservas de 1h', () => {
    const slots = generateShiftSlots([band({ intervalMinutes: 30 })], '21:00', 60, 60)
    expect(slots).toEqual(['18:00', '18:30', '19:00', '19:30', '20:00'])
  })

  it('cada faixa tem seu passo; sem intervalo próprio usa o da quadra', () => {
    const tarde = band({ key: 't', startTime: '16:00', endTime: '18:00', intervalMinutes: null })
    const nobre = band({ key: 'n', startTime: '18:00', endTime: '20:00', intervalMinutes: 30 })
    expect(generateShiftSlots([tarde, nobre], '20:00', 60, 60)).toEqual(['16:00', '17:00', '18:00', '18:30', '19:00'])
  })

  it('não oferece horário que termina depois do fechamento ou exatamente na meia-noite', () => {
    const noite = band({ startTime: '22:00', endTime: '00:00', intervalMinutes: 30 })
    expect(generateShiftSlots([noite], '00:00', 60, 60)).toEqual(['22:00', '22:30'])
  })
})

describe('nextShiftBoundaryAfter', () => {
  const shifts = [band({ startTime: '12:00', endTime: '18:00' }), band({ startTime: '18:00', endTime: '21:00' })]

  it('acha a próxima borda de faixa depois do minuto informado', () => {
    expect(nextShiftBoundaryAfter(shifts, 17 * 60 + 30)).toBe(18 * 60)
  })

  it('retorna null depois da última borda', () => {
    expect(nextShiftBoundaryAfter(shifts, 21 * 60)).toBeNull()
  })
})

describe('faixa rotativa', () => {
  const tarde = band({ key: 't', startTime: '12:00', endTime: '18:00', intervalMinutes: 60 })
  const rot = band({ key: 'r', startTime: '18:00', endTime: '21:00', rotating: true, capacity: 20 })

  it('não gera horários normais dentro da faixa rotativa', () => {
    expect(generateShiftSlots([tarde, rot], '21:00', 60, 60)).toEqual(['12:00', '13:00', '14:00', '15:00', '16:00', '17:00'])
  })

  it('detecta horário normal que invade a faixa rotativa', () => {
    expect(overlapsRotating([tarde, rot], 17 * 60 + 30, 18 * 60 + 30)?.key).toBe('r')
    expect(overlapsRotating([tarde, rot], 17 * 60, 18 * 60)).toBeNull()
  })
})

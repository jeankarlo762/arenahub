import { describe, it, expect } from 'vitest'
import { computeRentalPayments } from './rental.service'

describe('computeRentalPayments — horários diferentes por dia', () => {
  // seg 4 horários, sex 1 horário, R$ 100 cada
  const input = {
    weekdays: [1, 5],
    slots: [
      { startTime: '18:00', endTime: '19:00', price: 100 },
      { startTime: '19:00', endTime: '20:00', price: 100, weekdays: [1] },
      { startTime: '20:00', endTime: '21:00', price: 100, weekdays: [1] },
      { startTime: '21:00', endTime: '22:00', price: 100, weekdays: [1] },
    ],
  }

  it('mensal: soma o valor de cada dia pelas ocorrências do mês', () => {
    // 01/06/2026 a 30/06/2026: 5 segundas e 4 sextas
    const [june] = computeRentalPayments({ ...input, startDate: '2026-06-01', endDate: '2026-06-30' })
    expect(june.amount).toBe(5 * 400 + 4 * 100)
  })

  it('diário: cada dia cobra só os horários dele', () => {
    const payments = computeRentalPayments({ ...input, startDate: '2026-06-01', endDate: '2026-06-05', paymentFrequency: 'DAILY' })
    expect(payments.map((p) => p.amount)).toEqual([400, 100])
  })
})

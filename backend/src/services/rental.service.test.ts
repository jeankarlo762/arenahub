import { describe, it, expect } from 'vitest'

import { computeRentalPayments, addMonthsClamped } from './rental.service'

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

describe('computeRentalPayments — ciclos a partir do início', () => {
  // toda segunda, 1 horário de R$ 100
  const weekly = { weekdays: [1], slots: [{ startTime: '19:00', endTime: '20:00', price: 100 }] }

  it('plano de 1 mês começando no meio do mês gera UMA cobrança', () => {
    // 26/10/2026 (segunda) a 25/11/2026: 26/10, 02, 09, 16, 23/11
    const payments = computeRentalPayments({ ...weekly, startDate: '2026-10-26', endDate: '2026-11-25' })
    expect(payments).toHaveLength(1)
    expect(payments[0].amount).toBe(500)
    expect(payments[0].dueDate).toEqual(new Date(2026, 9, 26))
  })

  it('valor mensal fixo cobra o mesmo valor em meses de 4 ou 5 ocorrências', () => {
    const payments = computeRentalPayments({ ...weekly, startDate: '2026-06-01', endDate: '2026-08-31', monthlyPrice: 380 })
    expect(payments.map((p) => p.amount)).toEqual([380, 380, 380])
  })

  it('valor fixo: ciclo incompleto cobra pelas ocorrências, no máximo o fixo', () => {
    // 01/06 a 10/07: junho cheio + 01–10/07 (só a segunda 06/07)
    const payments = computeRentalPayments({ ...weekly, startDate: '2026-06-01', endDate: '2026-07-10', monthlyPrice: 380 })
    expect(payments).toHaveLength(2)
    expect(payments[0].amount).toBe(380)
    expect(payments[1].amount).toBe(100)
  })

  it('dia de vencimento cai dentro do ciclo', () => {
    const [p] = computeRentalPayments({ ...weekly, startDate: '2026-10-26', endDate: '2026-11-25', paymentDay: 5 })
    expect(p.dueDate).toEqual(new Date(2026, 10, 5))
  })

  it('não cobra de novo o período já pago', () => {
    const payments = computeRentalPayments({
      ...weekly, startDate: '2026-06-01', endDate: '2026-08-31', monthlyPrice: 380, coveredUntil: '2026-06-30',
    })
    expect(payments.map((p) => p.periodStart)).toEqual([new Date(2026, 6, 1), new Date(2026, 7, 1)])
  })

  it('pago até o meio de um ciclo: cobra só o restante', () => {
    // pago até 15/07; restam segundas 20 e 27/07
    const payments = computeRentalPayments({
      ...weekly, startDate: '2026-07-01', endDate: '2026-07-31', coveredUntil: '2026-07-15',
    })
    expect(payments).toHaveLength(1)
    expect(payments[0].amount).toBe(200)
    expect(payments[0].periodStart).toEqual(new Date(2026, 6, 16))
  })
})

describe('addMonthsClamped', () => {
  it('31/01 + 1 mês = último dia de fevereiro', () => {
    expect(addMonthsClamped(new Date(2026, 0, 31), 1)).toEqual(new Date(2026, 1, 28))
  })
})

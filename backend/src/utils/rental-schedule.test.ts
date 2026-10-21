import { describe, it, expect } from 'vitest'
import { slotsForWeekday, dayRevenue, normalizeRentalSlots } from './rental-schedule'

// seg/qua 4 horários, ter/qui 2, sex 1
const WEEKDAYS = [1, 2, 3, 4, 5]
const SLOTS = [
  { startTime: '18:00', endTime: '19:00', price: 100 },
  { startTime: '19:00', endTime: '20:00', price: 100, weekdays: [1, 2, 3, 4] },
  { startTime: '20:00', endTime: '21:00', price: 100, weekdays: [1, 3] },
  { startTime: '21:00', endTime: '22:00', price: 100, weekdays: [1, 3] },
]

describe('slotsForWeekday', () => {
  it('aplica a grade de cada dia', () => {
    expect(slotsForWeekday(WEEKDAYS, SLOTS, 1)).toHaveLength(4)
    expect(slotsForWeekday(WEEKDAYS, SLOTS, 2)).toHaveLength(2)
    expect(slotsForWeekday(WEEKDAYS, SLOTS, 3)).toHaveLength(4)
    expect(slotsForWeekday(WEEKDAYS, SLOTS, 4)).toHaveLength(2)
    expect(slotsForWeekday(WEEKDAYS, SLOTS, 5)).toHaveLength(1)
    expect(slotsForWeekday(WEEKDAYS, SLOTS, 6)).toHaveLength(0)
  })

  it('horário sem dias próprios vale em todos os dias (cadastros antigos)', () => {
    const old: { startTime: string; weekdays?: number[] }[] = [{ startTime: '08:00' }]
    expect(slotsForWeekday([2, 4], old, 2)).toEqual(old)
    expect(slotsForWeekday([2, 4], old, 3)).toEqual([])
  })
})

describe('dayRevenue', () => {
  it('soma só os horários do dia', () => {
    expect(dayRevenue(WEEKDAYS, SLOTS, 1)).toBe(400)
    expect(dayRevenue(WEEKDAYS, SLOTS, 2)).toBe(200)
    expect(dayRevenue(WEEKDAYS, SLOTS, 5)).toBe(100)
  })
})

describe('normalizeRentalSlots', () => {
  it('tira dias fora do mensalista e some com a lista quando cobre todos', () => {
    const out = normalizeRentalSlots([1, 3], [
      { startTime: '18:00', weekdays: [3, 1] },
      { startTime: '19:00', weekdays: [1, 6] },
      { startTime: '20:00', weekdays: [] },
    ])
    expect(out).toEqual([{ startTime: '18:00' }, { startTime: '19:00', weekdays: [1] }, { startTime: '20:00' }])
  })
})

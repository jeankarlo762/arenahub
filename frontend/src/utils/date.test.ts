import { describe, it, expect, vi, afterEach } from 'vitest'
import { toInputDate, isSlotPast, timesOverlap, timeToMinutes } from './date'

describe('toInputDate', () => {
  it('formats a Date as YYYY-MM-DD', () => {
    expect(toInputDate(new Date('2026-09-02T15:00:00'))).toBe('2026-09-02')
  })

  it('formats an ISO string the same way', () => {
    expect(toInputDate('2026-09-02T15:00:00.000Z')).toBe('2026-09-02')
  })
})

describe('timesOverlap (frontend copy — must match backend semantics)', () => {
  it('blocks a candidate that overlaps a chosen 1h slot, frees the one starting exactly when it ends', () => {
    // Mesmo cenário do link público: escolheu 09:30 (cobre até 10:30).
    expect(timesOverlap('09:00', '10:00', '09:30', '10:30')).toBe(true)
    expect(timesOverlap('09:30', '10:30', '09:30', '10:30')).toBe(true)
    expect(timesOverlap('10:00', '11:00', '09:30', '10:30')).toBe(true)
    expect(timesOverlap('10:30', '11:30', '09:30', '10:30')).toBe(false)
  })
})

describe('timeToMinutes', () => {
  it('converts HH:MM to minutes since midnight', () => {
    expect(timeToMinutes('00:00')).toBe(0)
    expect(timeToMinutes('09:30')).toBe(570)
    expect(timeToMinutes('23:59')).toBe(1439)
  })
})

describe('isSlotPast', () => {
  afterEach(() => vi.useRealTimers())

  it('is never past for a date other than today', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-09-02T10:00:00'))
    expect(isSlotPast('2026-09-03', '00:00')).toBe(false)
    expect(isSlotPast('2026-09-01', '23:59')).toBe(false)
  })

  it('is past once the clock reaches the slot start time, today', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-09-02T10:00:00'))
    expect(isSlotPast('2026-09-02', '09:59')).toBe(true)
    expect(isSlotPast('2026-09-02', '10:00')).toBe(true) // limite: já considera encerrado
    expect(isSlotPast('2026-09-02', '10:01')).toBe(false)
  })
})

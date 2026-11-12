import { describe, it, expect } from 'vitest'
import {
  timeToMinutes,
  minutesToTime,
  generateSlots,
  timesOverlap,
  closingTimeToMinutes,
  isBusinessDay,
  subtractBusinessDays,
  formatDateBR,
} from './date'

describe('timeToMinutes / minutesToTime', () => {
  it('converts HH:MM to minutes and back', () => {
    expect(timeToMinutes('09:30')).toBe(570)
    expect(timeToMinutes('00:00')).toBe(0)
    expect(timeToMinutes('23:59')).toBe(1439)
    expect(minutesToTime(570)).toBe('09:30')
    expect(minutesToTime(0)).toBe('00:00')
  })
})

describe('closingTimeToMinutes', () => {
  it('treats "00:00" as midnight (end of day), not the start', () => {
    expect(closingTimeToMinutes('00:00')).toBe(1440)
  })

  it('behaves like timeToMinutes for any other time', () => {
    expect(closingTimeToMinutes('23:59')).toBe(1439)
    expect(closingTimeToMinutes('14:00')).toBe(840)
  })
})

describe('generateSlots', () => {
  it('steps by duration when no separate interval is given (legacy behavior)', () => {
    expect(generateSlots('08:00', '11:00', 60)).toEqual(['08:00', '09:00', '10:00'])
  })

  it('decouples step from duration — 30min step, 60min duration', () => {
    // Cenário do pedido: horários a cada 30min, cada um ocupando 1h.
    expect(generateSlots('09:00', '11:30', 30, 60)).toEqual(['09:00', '09:30', '10:00', '10:30'])
  })

  it('never offers a slot whose full duration would not fit before closing', () => {
    // Fecha às 11:00 — um horário de 60min só cabe até as 10:00, mesmo com passo de 30min.
    const slots = generateSlots('09:00', '11:00', 30, 60)
    expect(slots).toEqual(['09:00', '09:30', '10:00'])
    expect(slots).not.toContain('10:30') // 10:30 + 60min = 11:30, passaria do fechamento
  })

  it('returns an empty list when the window is smaller than the duration', () => {
    expect(generateSlots('09:00', '09:30', 60)).toEqual([])
  })

  it('treats a "00:00" closing time as midnight, not "closes before it opens"', () => {
    // Regressão: 14:00-00:00 costumava gerar [] porque "00:00" virava 0min,
    // menor que qualquer horário de abertura.
    const slots = generateSlots('20:00', '00:00', 60)
    expect(slots).toEqual(['20:00', '21:00', '22:00'])
  })

  it('never offers a slot ending exactly at midnight (would display as "24:00")', () => {
    // Fecha à meia-noite — 23:00 encaixaria (23:00+60=00:00), mas terminar
    // exatamente na virada do dia mostraria um horário inválido ("24:00").
    const slots = generateSlots('22:00', '00:00', 60)
    expect(slots).toEqual(['22:00'])
    expect(slots).not.toContain('23:00')
  })
})

describe('timesOverlap', () => {
  it('detects overlap between two arbitrary ranges', () => {
    expect(timesOverlap('09:00', '10:00', '09:30', '10:30')).toBe(true)
    expect(timesOverlap('09:30', '10:30', '09:00', '10:00')).toBe(true)
  })

  it('does not consider touching boundaries as overlap (half-open interval)', () => {
    // Uma reserva das 09:30 às 10:30 NÃO deve bloquear um horário que começa
    // exatamente às 10:30 — é o que permite escolher 09:30 e depois ver
    // 10:00 ocupado mas 10:30 livre no link público.
    expect(timesOverlap('09:00', '10:00', '10:00', '11:00')).toBe(false)
    expect(timesOverlap('09:30', '10:30', '10:30', '11:30')).toBe(false)
  })

  it('confirms the exact scenario from the "select 09:30, blocks 09:00/10:00, frees 10:30" request', () => {
    // Reserva 09:30-10:30 (1h). Candidatos de 30 em 30 min: 09:00, 09:30, 10:00, 10:30.
    const booking = { start: '09:30', end: '10:30' }
    const candidates = [
      { start: '09:00', end: '10:00', shouldBeBlocked: true },
      { start: '09:30', end: '10:30', shouldBeBlocked: true }, // a própria reserva
      { start: '10:00', end: '11:00', shouldBeBlocked: true },
      { start: '10:30', end: '11:30', shouldBeBlocked: false },
    ]
    for (const c of candidates) {
      expect(timesOverlap(c.start, c.end, booking.start, booking.end)).toBe(c.shouldBeBlocked)
    }
  })

  it('detects full containment in either direction', () => {
    expect(timesOverlap('09:00', '12:00', '10:00', '11:00')).toBe(true)
    expect(timesOverlap('10:00', '11:00', '09:00', '12:00')).toBe(true)
  })
})

describe('isBusinessDay', () => {
  it('treats Saturday and Sunday as non-business days', () => {
    expect(isBusinessDay(new Date('2026-09-05T12:00:00'))).toBe(false) // sábado
    expect(isBusinessDay(new Date('2026-09-06T12:00:00'))).toBe(false) // domingo
  })

  it('treats Monday through Friday as business days (no holiday calendar)', () => {
    expect(isBusinessDay(new Date('2026-09-07T12:00:00'))).toBe(true) // segunda
    expect(isBusinessDay(new Date('2026-09-02T12:00:00'))).toBe(true) // quarta
  })
})

describe('subtractBusinessDays', () => {
  it('skips weekends when counting backward', () => {
    // Quarta 2026-09-09, menos 2 dias úteis -> segunda 2026-09-07 (pula o fim de semana).
    const result = subtractBusinessDays(new Date('2026-09-09T00:00:00'), 2)
    expect(result.toISOString().slice(0, 10)).toBe('2026-09-07')
  })

  it('does not count the starting date itself', () => {
    // Segunda menos 1 dia útil -> sexta anterior (pula sáb/dom).
    const result = subtractBusinessDays(new Date('2026-09-07T00:00:00'), 1)
    expect(result.toISOString().slice(0, 10)).toBe('2026-09-04')
  })
})

describe('formatDateBR', () => {
  it('formats a date as DD/MM/YYYY', () => {
    expect(formatDateBR(new Date('2026-09-02T12:00:00Z'))).toBe('02/09/2026')
  })
})

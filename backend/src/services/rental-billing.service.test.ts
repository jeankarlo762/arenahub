import { describe, it, expect } from 'vitest'
import { nextOccurrenceDate, shouldReleaseNow } from './rental-billing.service'

describe('nextOccurrenceDate', () => {
  it('finds the first date on/after `from` matching one of the weekdays', () => {
    // Período: 2026-09-01 (ter) a 2026-09-30, mensalista às terças (2) e quintas (4).
    const result = nextOccurrenceDate(
      new Date('2026-09-01T00:00:00'),
      new Date('2026-09-30T00:00:00'),
      [2, 4],
      new Date('2026-09-02T00:00:00'), // busca a partir de quarta 09-02
    )
    // Próxima terça/quinta a partir de 09-02 (quarta) é quinta 09-03.
    expect(result?.toISOString().slice(0, 10)).toBe('2026-09-03')
  })

  it('returns null when no weekday match remains inside the period', () => {
    const result = nextOccurrenceDate(
      new Date('2026-09-01T00:00:00'),
      new Date('2026-09-03T00:00:00'), // período termina antes de qualquer terça/quinta restante
      [2, 4],
      new Date('2026-09-04T00:00:00'), // busca já depois do fim do período
    )
    expect(result).toBeNull()
  })

  it('never returns a date before `from`, even if periodStart is earlier', () => {
    const result = nextOccurrenceDate(
      new Date('2026-08-01T00:00:00'),
      new Date('2026-09-30T00:00:00'),
      [3], // quartas
      new Date('2026-09-02T00:00:00'), // já é quarta
    )
    expect(result?.toISOString().slice(0, 10)).toBe('2026-09-02')
  })
})

describe('shouldReleaseNow — regressão do bug de liberação prematura', () => {
  it('does NOT release a payment created minutes ago even if the occurrence is already within the 2-business-day window', () => {
    // Cenário do bug real: cliente assina mensalista quarta (2026-09-02) pra
    // uma ocorrência já em cima da hora (menos de 2 dias úteis de distância).
    // Sem o piso de carência, isso liberava o horário no próximo ciclo do
    // agendador (30 min depois), antes do cliente ter qualquer chance de pagar.
    const createdAt = new Date('2026-09-02T10:00:00')
    const now = new Date('2026-09-02T10:25:00') // 25 min depois — mesmo ciclo do agendador
    const today = new Date('2026-09-02T00:00:00')
    const next = new Date('2026-09-03T00:00:00') // ocorrência amanhã — já dentro dos 2 dias úteis

    expect(shouldReleaseNow(next, createdAt, today, now)).toBe(false)
  })

  it('DOES release once both the 2-business-day threshold AND the 24h grace period have passed', () => {
    const createdAt = new Date('2026-08-20T10:00:00') // cadastro antigo
    const now = new Date('2026-09-02T10:00:00')
    const today = new Date('2026-09-02T00:00:00')
    const next = new Date('2026-09-03T00:00:00') // amanhã — dentro dos 2 dias úteis

    expect(shouldReleaseNow(next, createdAt, today, now)).toBe(true)
  })

  it('does NOT release when the occurrence is still more than 2 business days away, regardless of grace period', () => {
    const createdAt = new Date('2026-08-01T10:00:00') // bem antigo, grace period já passou
    const now = new Date('2026-09-02T10:00:00')
    const today = new Date('2026-09-02T00:00:00')
    const next = new Date('2026-09-10T00:00:00') // daqui a mais de 2 dias úteis

    expect(shouldReleaseNow(next, createdAt, today, now)).toBe(false)
  })

  it('releases exactly at the 24h grace boundary once the due date has passed', () => {
    const createdAt = new Date('2026-09-01T10:00:00')
    const today = new Date('2026-09-02T00:00:00')
    const next = new Date('2026-09-02T00:00:00') // ocorrência é hoje -> dueAt já passou

    const justBefore = new Date(createdAt.getTime() + 24 * 60 * 60 * 1000 - 1000)
    const atBoundary = new Date(createdAt.getTime() + 24 * 60 * 60 * 1000)

    expect(shouldReleaseNow(next, createdAt, today, justBefore)).toBe(false)
    expect(shouldReleaseNow(next, createdAt, today, atBoundary)).toBe(true)
  })
})

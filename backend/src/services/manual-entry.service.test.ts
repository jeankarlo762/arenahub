import { describe, it, expect, vi } from 'vitest'

vi.mock('../shared/config/database', () => ({ prisma: {} }))

import { assertNotFuture, manualDateFilter, todayInBrazil } from './manual-entry.service'

describe('lançamento manual', () => {
  it('aceita hoje e datas passadas', () => {
    expect(() => assertNotFuture('2026-10-26', '2026-10-26')).not.toThrow()
    expect(() => assertNotFuture('2026-01-10', '2026-10-26')).not.toThrow()
  })

  it('recusa data futura', () => {
    expect(() => assertNotFuture('2026-10-27', '2026-10-26')).toThrow('data passada')
  })

  it('hoje segue o horário de Brasília', () => {
    // 01:00 UTC do dia 27 ainda é dia 26 em Brasília
    expect(todayInBrazil(new Date('2026-10-27T01:00:00Z'))).toBe('2026-10-26')
  })

  it('filtro de período inclui os dois extremos', () => {
    expect(manualDateFilter('2026-10-01', '2026-10-31')).toEqual({
      gte: new Date('2026-10-01T00:00:00Z'),
      lte: new Date('2026-10-31T00:00:00Z'),
    })
    expect(manualDateFilter()).toBeUndefined()
  })
})

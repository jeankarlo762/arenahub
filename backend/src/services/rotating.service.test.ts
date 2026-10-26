import { describe, it, expect } from 'vitest'
import { checkCapacity, todayInBrazil } from './rotating.service'

describe('checkCapacity — limite de vagas do rotativo', () => {
  it('sem limite sempre cabe', () => {
    expect(checkCapacity(null, 100, 5)).toEqual({ ok: true })
  })

  it('cabe quando ainda há vagas suficientes para a pessoa e os amigos', () => {
    expect(checkCapacity(20, 17, 3)).toEqual({ ok: true })
  })

  it('lotado vira Esgotado', () => {
    expect(checkCapacity(20, 20, 1)).toEqual({ ok: false, message: 'Esgotado' })
  })

  it('avisa quantas vagas restam quando o grupo não cabe', () => {
    expect(checkCapacity(20, 18, 3)).toEqual({ ok: false, message: 'Restam só 2 vagas neste horário' })
  })
})

describe('todayInBrazil', () => {
  it('usa o dia de São Paulo, não o UTC (02:00 UTC ainda é o dia anterior no Brasil)', () => {
    expect(todayInBrazil(new Date('2026-10-27T02:00:00Z'))).toBe('2026-10-26')
  })
})

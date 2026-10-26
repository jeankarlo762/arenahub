import { describe, it, expect } from 'vitest'
import { findBandOverlap } from './court-band.service'

const b = (name: string, startTime: string, endTime: string, active = true) => ({ name, startTime, endTime, active })

describe('findBandOverlap — faixas ativas da mesma quadra não podem se sobrepor', () => {
  it('aceita faixas encostadas (fim de uma = início da outra)', () => {
    expect(findBandOverlap([b('Tarde', '12:00', '18:00'), b('Nobre', '18:00', '21:00'), b('Noite', '21:00', '00:00')])).toBeNull()
  })

  it('aponta as duas faixas que se sobrepõem', () => {
    expect(findBandOverlap([b('Noite', '18:00', '00:00'), b('Nobre', '18:00', '21:00')])).toEqual(['Noite', 'Nobre'])
  })

  it('ignora faixas desativadas', () => {
    expect(findBandOverlap([b('Noite', '18:00', '00:00', false), b('Nobre', '18:00', '21:00')])).toBeNull()
  })
})

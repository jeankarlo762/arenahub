import { describe, it, expect, vi } from 'vitest'

vi.mock('../shared/config/database', () => ({ prisma: {} }))
vi.mock('./whatsapp.service', () => ({ sendMessage: vi.fn() }))

import { couponDiscount, signupEntry } from './tournament-signup.service'

const coupon = { amount: 20, active: true, expiresAt: null, maxUses: null, usedCount: 0 }

describe('couponDiscount — cupom em R$ no link do torneio', () => {
  it('desconta o valor do cupom', () => {
    expect(couponDiscount(80, coupon)).toBe(20)
  })

  it('nunca desconta mais que a inscrição', () => {
    expect(couponDiscount(15, coupon)).toBe(15)
  })

  it('recusa cupom inexistente, inativo, vencido ou esgotado', () => {
    expect(() => couponDiscount(80, null)).toThrow('Cupom inválido')
    expect(() => couponDiscount(80, { ...coupon, active: false })).toThrow('Cupom inválido')
    expect(() => couponDiscount(80, { ...coupon, expiresAt: new Date('2026-01-01T00:00:00Z') }, new Date('2026-02-01T00:00:00Z'))).toThrow('expirou')
    expect(() => couponDiscount(80, { ...coupon, maxUses: 2, usedCount: 2 })).toThrow('limite')
  })

  it('torneio sem valor de inscrição não aceita cupom', () => {
    expect(() => couponDiscount(0, coupon)).toThrow('não tem valor')
  })
})

describe('signupEntry — formulário segue a modalidade', () => {
  it('individual: um participante', () => {
    expect(signupEntry('INDIVIDUAL', undefined, [' Ana '])).toEqual({ name: 'Ana', players: ['Ana'] })
    expect(() => signupEntry('INDIVIDUAL', undefined, ['Ana', 'Bia'])).toThrow()
  })

  it('duplas: exatamente dois jogadores', () => {
    expect(signupEntry('DOUBLES', undefined, ['Ana', 'Bia']).name).toBe('Ana / Bia')
    expect(() => signupEntry('DOUBLES', undefined, ['Ana', ''])).toThrow('dois jogadores')
  })

  it('equipes: nome da equipe e jogadores', () => {
    expect(signupEntry('TEAM', 'Os Craques', ['Ana', 'Bia', 'Caio'])).toEqual({ name: 'Os Craques', players: ['Ana', 'Bia', 'Caio'] })
    expect(() => signupEntry('TEAM', '', ['Ana'])).toThrow('nome da equipe')
  })
})

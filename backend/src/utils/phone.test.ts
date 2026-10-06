import { describe, it, expect } from 'vitest'
import { brPhoneKey, isValidBrPhone, samePhone } from './phone'

describe('brPhoneKey', () => {
  const same = [
    '(48) 99908-7963',
    '48999087963',
    '4899087963', // sem o 9
    '+55 48 99908-7963',
    '5548999087963',
    '554899087963', // 55 e sem o 9
    '0 15 48 99908-7963', // 0 + operadora 15
    '155 48 99908-7963',
    '048 99908-7963',
  ]
  it.each(same)('%s → mesma chave', (raw) => {
    expect(brPhoneKey(raw)).toBe('4899087963')
  })

  it('telefone fixo', () => {
    expect(brPhoneKey('(48) 3333-4444')).toBe('4833334444')
    expect(brPhoneKey('+55 48 3333-4444')).toBe('4833334444')
    expect(brPhoneKey('554833334444')).toBe('4833334444')
  })

  it('DDD 55 (RS) não é confundido com o código do país', () => {
    expect(brPhoneKey('(55) 99123-4567')).toBe('5591234567')
    expect(brPhoneKey('55991234567')).toBe('5591234567')
    expect(brPhoneKey('+55 55 99123-4567')).toBe('5591234567')
  })

  it('DDD terminado em 9 com telefone fixo não vira celular', () => {
    expect(brPhoneKey('(49) 3333-4444')).toBe('4933334444')
    expect(brPhoneKey('554933334444')).toBe('4933334444')
  })

  it('inválidos', () => {
    expect(brPhoneKey('')).toBeNull()
    expect(brPhoneKey(null)).toBeNull()
    expect(brPhoneKey('99908-7963')).toBeNull() // sem DDD
    expect(brPhoneKey('(48) 99')).toBeNull()
    expect(brPhoneKey('(10) 99908-7963')).toBeNull() // DDD inválido (abaixo de 11)
    expect(brPhoneKey('(48) 49908-7963')).toBeNull() // 11 dígitos sem começar com 9
  })
})

describe('isValidBrPhone / samePhone', () => {
  it('valida DDD + número', () => {
    expect(isValidBrPhone('(48) 99908-7963')).toBe(true)
    expect(isValidBrPhone('4899087963')).toBe(true)
    expect(isValidBrPhone('99908-7963')).toBe(false)
  })

  it('compara ignorando 9 e 55', () => {
    expect(samePhone('(48) 99908-7963', '5548999087963')).toBe(true)
    expect(samePhone('4899087963', '+55 (48) 9 9908-7963')).toBe(true)
    expect(samePhone('(48) 99908-7963', '(48) 99908-7964')).toBe(false)
    expect(samePhone('(48) 99908-7963', '(47) 99908-7963')).toBe(false)
    expect(samePhone('', '')).toBe(false)
    expect(samePhone(null, '4899087963')).toBe(false)
  })
})

import { describe, expect, it } from 'vitest'
import { establishmentSchema } from './establishment.schema'

const base = {
  brandPrimary: null, brandSecondary: null, brandTertiary: null, openTime: null, closeTime: null, bookingDuration: null,
}

describe('establishmentSchema', () => {
  it('aceita tudo vazio (padrões do ArenaHub)', () => {
    expect(establishmentSchema.parse(base)).toEqual(base)
  })

  it('normaliza as cores para maiúsculas e recusa formato inválido', () => {
    expect(establishmentSchema.parse({ ...base, brandPrimary: '#b80000' }).brandPrimary).toBe('#B80000')
    expect(establishmentSchema.safeParse({ ...base, brandPrimary: 'red' }).success).toBe(false)
    expect(establishmentSchema.safeParse({ ...base, brandSecondary: '#FFF' }).success).toBe(false)
  })

  it('exige abrir e fechar juntos, com o fechamento depois da abertura', () => {
    expect(establishmentSchema.safeParse({ ...base, openTime: '08:00' }).success).toBe(false)
    expect(establishmentSchema.safeParse({ ...base, openTime: '22:00', closeTime: '08:00' }).success).toBe(false)
    expect(establishmentSchema.safeParse({ ...base, openTime: '08:00', closeTime: '23:00' }).success).toBe(true)
  })

  it('aceita fechar à meia-noite (00:00 = fim do dia)', () => {
    expect(establishmentSchema.safeParse({ ...base, openTime: '06:00', closeTime: '00:00' }).success).toBe(true)
  })

  it('aceita atualização parcial sem mexer no resto (Aparência e Funcionamento salvam separados)', () => {
    expect(establishmentSchema.parse({ brandPrimary: '#1d4ed8' })).toEqual({ brandPrimary: '#1D4ED8' })
    expect(establishmentSchema.parse({ bookingDuration: 60 })).toEqual({ bookingDuration: 60 })
    expect(establishmentSchema.safeParse({ openTime: '08:00' }).success).toBe(false)
  })

  it('limita a duração do agendamento', () => {
    expect(establishmentSchema.safeParse({ ...base, bookingDuration: 10 }).success).toBe(false)
    expect(establishmentSchema.safeParse({ ...base, bookingDuration: 60 }).success).toBe(true)
  })
})

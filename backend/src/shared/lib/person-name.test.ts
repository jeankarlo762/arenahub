import { describe, expect, it } from 'vitest'
import { formatPersonName, formatPersonNameFields } from './person-name'

describe('formatPersonName', () => {
  it('deixa a primeira letra de cada palavra maiúscula', () => {
    expect(formatPersonName('JOÃO DA SILVA')).toBe('João da Silva')
    expect(formatPersonName('  maria   dos santos e souza ')).toBe('Maria dos Santos e Souza')
    expect(formatPersonName('érica')).toBe('Érica')
  })

  it('trata hífen e apóstrofo', () => {
    expect(formatPersonName("ana-maria d'ávila")).toBe("Ana-Maria D'Ávila")
  })

  it('partícula no começo do nome fica maiúscula', () => {
    expect(formatPersonName('da costa')).toBe('Da Costa')
  })
})

describe('formatPersonNameFields', () => {
  it('formata só os campos de nome do model', () => {
    const data: Record<string, unknown> = { firstName: 'JOSÉ', lastName: 'de oliveira', notes: 'cliente VIP' }
    formatPersonNameFields('Client', data)
    expect(data).toEqual({ firstName: 'José', lastName: 'de Oliveira', notes: 'cliente VIP' })
  })

  it('aceita { set } e ignora a sessão do rotativo', () => {
    const update: Record<string, unknown> = { customerName: { set: 'PEDRO' } }
    formatPersonNameFields('Booking', update)
    expect(update.customerName).toEqual({ set: 'Pedro' })

    const session: Record<string, unknown> = { customerName: 'Rotativo · Noite VIP', rotating: true }
    formatPersonNameFields('Booking', session)
    expect(session.customerName).toBe('Rotativo · Noite VIP')
  })

  it('não mexe em models sem campo de nome de pessoa', () => {
    const data: Record<string, unknown> = { name: 'QUADRA 1' }
    formatPersonNameFields('Court', data)
    expect(data.name).toBe('QUADRA 1')
  })
})

import { describe, it, expect, vi } from 'vitest'

vi.mock('../shared/config/database', () => ({ prisma: {} }))
vi.mock('./whatsapp.service', () => ({ sendMessage: vi.fn() }))

import { renderTemplate, isReminderDue, bookingVars, WHATSAPP_TRIGGERS } from './whatsapp-messages.service'

describe('renderTemplate', () => {
  it('troca as variáveis conhecidas, inclusive repetidas', () => {
    expect(renderTemplate('Oi {nome}! {nome} na {quadra}', { nome: 'Ana', quadra: 'Quadra 2' })).toBe('Oi Ana! Ana na Quadra 2')
  })

  it('mantém variável desconhecida como está', () => {
    expect(renderTemplate('Oi {nome}, {xpto}', { nome: 'Ana' })).toBe('Oi Ana, {xpto}')
  })
})

describe('isReminderDue', () => {
  it('manda quando entra na antecedência', () => {
    expect(isReminderDue(60, 60)).toBe(true)
    expect(isReminderDue(50, 60)).toBe(true)
  })

  it('não manda antes da antecedência nem atrasado demais', () => {
    expect(isReminderDue(61, 60)).toBe(false)
    expect(isReminderDue(45, 60)).toBe(false)
    expect(isReminderDue(-5, 60)).toBe(false)
  })

  it('funciona com antecedência de 1 dia', () => {
    expect(isReminderDue(1435, 1440)).toBe(true)
    expect(isReminderDue(1300, 1440)).toBe(false)
  })
})

describe('bookingVars', () => {
  const base = { customerName: 'Ana', customerPhone: '11999999999', startTime: '19:00', endTime: '20:00', courtName: 'Quadra 1' }

  it('um horário', () => {
    const v = bookingVars('Arena X', [{ ...base, date: new Date('2026-10-25T00:00:00Z'), totalPrice: 100 }])
    expect(v).toMatchObject({ nome: 'Ana', arena: 'Arena X', quadra: 'Quadra 1', data: '25/10/2026', horario: '19:00 às 20:00', total: '100,00' })
    expect(v.agendamentos.split('\n')).toHaveLength(1)
  })

  it('vários horários somam o total e listam um por linha', () => {
    const v = bookingVars('Arena X', [
      { ...base, date: new Date('2026-10-25T00:00:00Z'), totalPrice: 100 },
      { ...base, date: new Date('2026-10-25T00:00:00Z'), startTime: '20:00', endTime: '21:00', totalPrice: 120, premium: true },
    ])
    expect(v.total).toBe('220,00')
    expect(v.data).toBe('25/10/2026')
    expect(v.horario).toBe('19:00 às 20:00, 20:00 às 21:00')
    expect(v.agendamentos.split('\n')).toHaveLength(2)
    expect(v.agendamentos).toContain('Horário nobre')
  })
})

describe('WHATSAPP_TRIGGERS', () => {
  it('só o lembrete tem antecedência', () => {
    const withOffset = Object.entries(WHATSAPP_TRIGGERS).filter(([, t]) => t.offset).map(([k]) => k)
    expect(withOffset).toEqual(['BOOKING_REMINDER'])
  })
})

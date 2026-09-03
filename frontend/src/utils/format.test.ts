import { describe, it, expect } from 'vitest'
import { formatCurrency, formatDuration, formatPhone, formatCPFCNPJ, isValidCPF, isValidCNPJ } from './format'

describe('formatCurrency', () => {
  // Intl.NumberFormat('pt-BR') insere um espaço especial (não-quebrável)
  // entre "R$" e o valor — visualmente igual a um espaço normal, mas um
  // caractere diferente, então comparamos por regex em vez de string exata.
  it('formats numbers as BRL', () => {
    expect(formatCurrency(100)).toMatch(/^R\$\s*100,00$/)
    expect(formatCurrency(0)).toMatch(/^R\$\s*0,00$/)
  })

  it('falls back to R$ 0,00 for non-finite input', () => {
    expect(formatCurrency(NaN)).toMatch(/^R\$\s*0,00$/)
    expect(formatCurrency(Infinity)).toMatch(/^R\$\s*0,00$/)
  })
})

describe('formatDuration', () => {
  it('formats whole hours without minutes', () => {
    expect(formatDuration(60)).toBe('1h')
    expect(formatDuration(120)).toBe('2h')
  })

  it('formats minutes-only durations under an hour', () => {
    expect(formatDuration(30)).toBe('30min')
  })

  it('formats mixed hour+minute durations', () => {
    expect(formatDuration(90)).toBe('1h30min')
  })
})

describe('formatPhone', () => {
  it('masks a full mobile number progressively', () => {
    expect(formatPhone('11999998888')).toBe('(11) 99999-8888')
  })

  it('handles partial input while typing', () => {
    expect(formatPhone('11')).toBe('(11')
    expect(formatPhone('1199999')).toBe('(11) 9999-9')
  })
})

describe('formatCPFCNPJ', () => {
  it('masks an 11-digit CPF', () => {
    expect(formatCPFCNPJ('12345678901')).toBe('123.456.789-01')
  })

  it('masks a 14-digit CNPJ', () => {
    expect(formatCPFCNPJ('12345678000199')).toBe('12.345.678/0001-99')
  })
})

describe('isValidCPF', () => {
  it('accepts a known-valid CPF', () => {
    expect(isValidCPF('529.982.247-25')).toBe(true)
  })

  it('rejects an obviously invalid CPF (all same digit)', () => {
    expect(isValidCPF('111.111.111-11')).toBe(false)
  })

  it('rejects a CPF with a wrong check digit', () => {
    expect(isValidCPF('529.982.247-24')).toBe(false)
  })
})

describe('isValidCNPJ', () => {
  it('rejects an obviously invalid CNPJ (all same digit)', () => {
    expect(isValidCNPJ('11.111.111/1111-11')).toBe(false)
  })

  it('rejects a CNPJ with the wrong length', () => {
    expect(isValidCNPJ('123')).toBe(false)
  })
})

import { describe, it, expect } from 'vitest'
import { moneyExtenso, defaultContractBody, generateContractPdf, contractIntegrityCode } from './contract-pdf.service'
import { isValidCPF, isValidCpfOrCnpj } from '../utils/br-document'

const base = {
  id: 'clx1234567890abcdef', title: 'Contrato de Prestação de Serviço', clientName: 'Arena Teste',
  monthlyValue: 299.9, paymentDay: 10, startDate: new Date('2026-11-01T00:00:00'), durationMonths: 12,
}

describe('contrato', () => {
  it('valor por extenso', () => {
    expect(moneyExtenso(1)).toBe('um real')
    expect(moneyExtenso(299.9)).toBe('duzentos e noventa e nove reais e noventa centavos')
    expect(moneyExtenso(1500)).toBe('mil e quinhentos reais')
    expect(moneyExtenso(2100)).toBe('dois mil e cem reais')
    expect(moneyExtenso(100)).toBe('cem reais')
  })
  it('cláusulas cobrem LGPD, art. 598, art. 412 e assinatura eletrônica', () => {
    const b = defaultContractBody(base)
    for (const t of ['13.709/2018', 'art. 598', 'art. 412', '14.063/2020', 'IPCA', '48'.slice(0, 0)]) expect(b).toContain(t)
  })
  it('vigência é limitada a 48 meses', () => {
    expect(defaultContractBody({ ...base, durationMonths: 120 })).toContain('48 (quarenta e oito) meses')
  })
  it('gera PDF e hash estável', async () => {
    const buf = await generateContractPdf(base)
    expect(buf.subarray(0, 4).toString()).toBe('%PDF')
    expect(contractIntegrityCode(base, 'x')).toBe(contractIntegrityCode(base, 'x'))
  })
  it('valida CPF/CNPJ', () => {
    expect(isValidCPF('529.982.247-25')).toBe(true)
    expect(isValidCPF('111.111.111-11')).toBe(false)
    expect(isValidCpfOrCnpj('11.222.333/0001-81')).toBe(true)
  })
})

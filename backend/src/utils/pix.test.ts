import { describe, it, expect } from 'vitest'
import { crc16, validatePixCopyPaste, pixWithAmount, depositCents } from './pix'

function tlv(id: string, value: string) {
  return `${id}${String(value.length).padStart(2, '0')}${value}`
}
function build(opts: { key?: string; amount?: string; dynamic?: boolean } = {}) {
  const account = tlv('00', 'br.gov.bcb.pix') + (opts.dynamic ? tlv('25', 'pix.example.com/qr/abc') : tlv('01', opts.key ?? '12345678901'))
  const body =
    tlv('00', '01') + tlv('26', account) + tlv('52', '0000') + tlv('53', '986') +
    (opts.amount ? tlv('54', opts.amount) : '') +
    tlv('58', 'BR') + tlv('59', 'ARENA TESTE') + tlv('60', 'SAO PAULO') + tlv('62', tlv('05', '***')) + '6304'
  return body + crc16(body)
}

describe('validatePixCopyPaste', () => {
  it('calcula o CRC16 de referência', () => {
    expect(crc16('123456789')).toBe('29B1')
  })
  it('aceita um código válido e extrai os dados', () => {
    const r = validatePixCopyPaste(build())
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.info).toEqual({ key: '12345678901', recipientName: 'ARENA TESTE', city: 'SAO PAULO', amount: null })
  })
  it('ignora espaços e quebras de linha colados junto', () => {
    const code = build()
    expect(validatePixCopyPaste(`  ${code.slice(0, 40)}\n${code.slice(40)} `).ok).toBe(true)
  })
  it('informa o valor fixo quando existe', () => {
    const r = validatePixCopyPaste(build({ amount: '50.00' }))
    expect(r.ok && r.info.amount).toBe('50.00')
  })
  it('rejeita código alterado (CRC)', () => {
    const r = validatePixCopyPaste(build().replace('ARENA', 'ARENX'))
    expect(r.ok).toBe(false)
  })
  it('rejeita texto que não é Pix, vazio e cortado', () => {
    expect(validatePixCopyPaste('').ok).toBe(false)
    expect(validatePixCopyPaste('chave@email.com').ok).toBe(false)
    expect(validatePixCopyPaste(build().slice(0, -6)).ok).toBe(false)
  })
  it('rejeita Pix dinâmico', () => {
    expect(validatePixCopyPaste(build({ dynamic: true })).ok).toBe(false)
  })
})

describe('pixWithAmount', () => {
  it('embute o valor, mantém a chave e gera CRC válido', () => {
    const out = pixWithAmount(build(), 4000)
    const r = validatePixCopyPaste(out)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.info).toMatchObject({ key: '12345678901', amount: '40.00', recipientName: 'ARENA TESTE' })
  })
  it('substitui um valor que já existia', () => {
    const r = validatePixCopyPaste(pixWithAmount(build({ amount: '50.00' }), 1234))
    expect(r.ok && r.info.amount).toBe('12.34')
  })
  it('recusa valor inválido', () => {
    expect(() => pixWithAmount(build(), 0)).toThrow()
  })
})

describe('depositCents', () => {
  it('calcula 1/3 arredondado', () => {
    expect(depositCents(12000, 100 / 3)).toBe(4000)
    expect(depositCents(10000, 100 / 3)).toBe(3333)
  })
})

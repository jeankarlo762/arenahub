import { describe, expect, it } from 'vitest'
import { buildPixPayload, checkoutTxid, crc16, toPixText, toPixTxid } from './pix-payload'
import { normalizePixKey } from './pix-key'

describe('crc16', () => {
  it('confere com o exemplo do manual do Pix (BCB)', () => {
    const semCrc =
      '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-426655440000' +
      '5204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304'
    expect(crc16(semCrc)).toBe('1D3D')
  })
})

describe('buildPixPayload', () => {
  it('monta o Pix com valor, recebedor e identificador da reserva', () => {
    const payload = buildPixPayload({
      key: '+5548999999999',
      receiverName: 'Arena do João',
      city: 'Tubarão',
      amount: 80,
      txid: 'cmabc123xyz',
    })
    expect(payload.startsWith('000201')).toBe(true)
    expect(payload).toContain('0014br.gov.bcb.pix0114+5548999999999')
    expect(payload).toContain('540580.00') // valor R$ 80,00
    expect(payload).toContain('5913Arena do Joao') // sem acento
    expect(payload).toContain('6007Tubarao')
    expect(payload).toContain('62150511cmabc123xyz')
    // O CRC no fim confere com o restante do código.
    expect(payload.slice(-4)).toBe(crc16(payload.slice(0, -4)))
  })

  it('arredonda o valor em centavos', () => {
    const payload = buildPixPayload({ key: 'a@b.com', receiverName: 'Arena', city: 'Tubarao', amount: 37.5 })
    expect(payload).toContain('540537.50')
  })

  it('recusa valor zero ou negativo', () => {
    expect(() => buildPixPayload({ key: 'a@b.com', receiverName: 'Arena', city: 'Tubarao', amount: 0 })).toThrow()
  })
})

describe('toPixText e toPixTxid', () => {
  it('corta nome e cidade no limite do padrão', () => {
    expect(toPixText('Arena Esportiva Muito Grande de Tubarão', 25)).toBe('Arena Esportiva Muito Gra')
    expect(toPixText('São José dos Campos', 15)).toBe('Sao Jose dos Ca')
  })

  it('usa só letras e números no txid, com "***" quando vazio', () => {
    expect(toPixTxid('ab-12_cd')).toBe('ab12cd')
    expect(toPixTxid('')).toBe('***')
  })
})

describe('normalizePixKey', () => {
  it('aceita celular com ou sem 55 e devolve +55', () => {
    expect(normalizePixKey('PHONE', '(48) 99999-9999')).toBe('+5548999999999')
    expect(normalizePixKey('PHONE', '+55 48 99999-9999')).toBe('+5548999999999')
  })

  it('valida CPF e CNPJ pelos dígitos verificadores', () => {
    expect(normalizePixKey('CPF', '529.982.247-25')).toBe('52998224725')
    expect(normalizePixKey('CPF', '111.111.111-11')).toBeNull()
    expect(normalizePixKey('CNPJ', '11.222.333/0001-81')).toBe('11222333000181')
  })

  it('normaliza e-mail e chave aleatória', () => {
    expect(normalizePixKey('EMAIL', ' Arena@Exemplo.com ')).toBe('arena@exemplo.com')
    expect(normalizePixKey('EVP', '123E4567-E12B-12D1-A456-426655440000')).toBe('123e4567-e12b-12d1-a456-426655440000')
    expect(normalizePixKey('EVP', 'nao-e-uma-chave')).toBeNull()
  })
})

describe('checkoutTxid', () => {
  it('gera txid válido (até 25 letras/números) e diferente a cada código', () => {
    const id = 'cmabc123def456ghi789jkl0m'
    const a = checkoutTxid(id, 1_000_000)
    const b = checkoutTxid(id, 2_000_000)
    expect(a).toMatch(/^[A-Za-z0-9]{1,25}$/)
    expect(a).not.toBe(b)
  })
})

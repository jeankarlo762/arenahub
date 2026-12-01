// Pix "copia e cola" = BR Code (EMV® QRCPS, padrão do Banco Central): uma
// sequência de campos TLV (id 2 dígitos + tamanho 2 dígitos + valor) que
// termina no campo 63 (CRC16). Aqui só validamos e extraímos o que a arena
// precisa conferir — o texto é guardado exatamente como foi colado, porque o
// CRC amarra o conteúdo (alterar qualquer caractere invalida o código).

export interface PixInfo {
  key: string | null
  recipientName: string | null
  city: string | null
  /** Valor fixo embutido no código (campo 54), se houver. */
  amount: string | null
}

// CRC16/CCITT-FALSE (poly 0x1021, init 0xFFFF), exigido pelo BR Code.
export function crc16(input: string): string {
  let crc = 0xffff
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

function parseTlv(payload: string): Map<string, string> | null {
  const fields = new Map<string, string>()
  let i = 0
  while (i < payload.length) {
    if (i + 4 > payload.length) return null
    const id = payload.slice(i, i + 2)
    const len = Number(payload.slice(i + 2, i + 4))
    if (!/^\d{2}$/.test(id) || !Number.isInteger(len) || payload.slice(i + 2, i + 4).trim() === '') return null
    const value = payload.slice(i + 4, i + 4 + len)
    if (value.length !== len) return null
    fields.set(id, value)
    i += 4 + len
  }
  return fields
}

export type PixValidation = { ok: true; code: string; info: PixInfo } | { ok: false; error: string }

export function validatePixCopyPaste(raw: string): PixValidation {
  // Ao copiar, muita gente leva quebra de linha ou espaço nas pontas junto.
  // Espaço no meio é legítimo (ex.: nome "ARENA TESTE"), então não é removido.
  const code = raw.replace(/[\r\n\t]+/g, '').trim()
  if (!code) return { ok: false, error: 'Cole o código Pix copia e cola' }
  if (!code.startsWith('000201')) {
    return { ok: false, error: 'Isso não parece um Pix copia e cola. Ele começa com 000201.' }
  }
  const crcAt = code.length - 8
  if (crcAt < 0 || code.slice(crcAt, crcAt + 4) !== '6304') {
    return { ok: false, error: 'Código incompleto. Copie o código inteiro, até o final.' }
  }
  if (crc16(code.slice(0, code.length - 4)) !== code.slice(-4).toUpperCase()) {
    return { ok: false, error: 'Código inválido ou cortado. Copie de novo, inteiro, no app do banco.' }
  }
  const fields = parseTlv(code)
  if (!fields) return { ok: false, error: 'Código Pix com formato inválido' }

  // Conta Pix fica no campo 26 (ou 26–51) com GUI br.gov.bcb.pix.
  let account: Map<string, string> | null = null
  for (let n = 26; n <= 51; n++) {
    const sub = fields.get(String(n))
    const parsed = sub ? parseTlv(sub) : null
    if (parsed?.get('00')?.toLowerCase() === 'br.gov.bcb.pix') { account = parsed; break }
  }
  if (!account) return { ok: false, error: 'Este código não é de um Pix' }
  // Cobrança com URL (campo 25 dentro do 26) é Pix dinâmico: expira e não serve como código fixo.
  if (account.has('25') && !account.has('01')) {
    return { ok: false, error: 'Este é um Pix de cobrança (dinâmico) e expira. Use o código da sua chave Pix, sem valor.' }
  }
  return {
    ok: true,
    code,
    info: {
      key: account.get('01') ?? null,
      recipientName: fields.get('59') ?? null,
      city: fields.get('60') ?? null,
      amount: fields.get('54') ?? null,
    },
  }
}

function parseTlvList(payload: string): Array<[string, string]> | null {
  const out: Array<[string, string]> = []
  let i = 0
  while (i < payload.length) {
    if (i + 4 > payload.length) return null
    const id = payload.slice(i, i + 2)
    const lenStr = payload.slice(i + 2, i + 4)
    const len = Number(lenStr)
    if (!/^\d{2}$/.test(id) || !/^\d{2}$/.test(lenStr)) return null
    const value = payload.slice(i + 4, i + 4 + len)
    if (value.length !== len) return null
    out.push([id, value])
    i += 4 + len
  }
  return out
}

/** Valor do sinal em centavos: percentual do total, arredondado. */
export function depositCents(totalCents: number, percent: number): number {
  return Math.round((totalCents * percent) / 100)
}

/**
 * Gera, a partir do Pix copia e cola da arena (a chave dela), um Pix com o
 * VALOR embutido (campo 54) e o CRC recalculado. Nos apps de banco o valor
 * vem travado, então o cliente não consegue pagar menos que o sinal.
 */
export function pixWithAmount(storedCode: string, amountCents: number): string {
  if (!Number.isInteger(amountCents) || amountCents <= 0) throw new Error('Valor do Pix inválido')
  const v = validatePixCopyPaste(storedCode)
  if (!v.ok) throw new Error(v.error)
  const fields = parseTlvList(v.code)
  if (!fields) throw new Error('Código Pix com formato inválido')
  const amount = (amountCents / 100).toFixed(2)
  const kept = fields.filter(([id]) => id !== '54' && id !== '63')
  const at = kept.findIndex(([id]) => Number(id) > 54)
  const withAmount: Array<[string, string]> = [...kept]
  withAmount.splice(at === -1 ? kept.length : at, 0, ['54', amount])
  const body = withAmount.map(([id, val]) => `${id}${String(val.length).padStart(2, '0')}${val}`).join('') + '6304'
  return body + crc16(body)
}

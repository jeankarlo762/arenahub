// Telefones brasileiros: chave de comparação que ignora formatação, o código do
// país (55, +55) e o 9º dígito dos celulares. Serve para saber se dois cadastros
// são o mesmo telefone, não para formatar nem para enviar mensagens.
//
// Exemplos que geram a MESMA chave (4899908796 3 → "4899087963"):
//   (48) 99908-7963 · 48999087963 · 4899087963 (sem o 9) · +55 48 99908-7963
//   5548999087963 · 5548 9908-7963 · 0 15 48 99908-7963 (operadora) · 155 48 99908-7963

const onlyDigits = (v: string) => v.replace(/\D/g, '')

/**
 * Devolve DDD + 8 últimos dígitos (10 dígitos), ou null quando não dá para
 * reconhecer um telefone brasileiro (sem DDD, curto demais, DDD inválido...).
 */
export function brPhoneKey(raw: string | null | undefined): string | null {
  if (!raw) return null
  let d = onlyDigits(raw).replace(/^0+/, '') // zero de tronco (0 + DDD)
  if (!d) return null

  // Código do país: 55 + (10 ou 11 dígitos). Com 10/11 dígitos o "55" é o DDD do RS.
  if (d.length >= 12 && d.startsWith('55')) d = d.slice(2)

  // Qualquer outro prefixo extra (código de operadora "15", "155"...): o telefone
  // é sempre o final. Celular tem o 9 na 9ª posição contando do fim.
  if (d.length > 11) d = d[d.length - 9] === '9' ? d.slice(-11) : d.slice(-10)

  if (d.length !== 10 && d.length !== 11) return null

  const ddd = d.slice(0, 2)
  let number = d.slice(2)
  if (Number(ddd) < 11) return null // DDDs vão de 11 a 99

  if (d.length === 11) {
    if (number[0] !== '9') return null // 11 dígitos só existem para celular (começa com 9)
    number = number.slice(1) // descarta o 9º dígito para casar com cadastros antigos (sem o 9)
  }
  return ddd + number
}

/** Telefone completo: DDD + número (com ou sem o 9, com ou sem 55). */
export function isValidBrPhone(raw: string | null | undefined): boolean {
  return brPhoneKey(raw) !== null
}

/**
 * Mesmo telefone? Compara pela chave; quando algum dos dois não é um número
 * brasileiro reconhecível, cai para igualdade dos dígitos (nunca casa vazio).
 */
export function samePhone(a: string | null | undefined, b: string | null | undefined): boolean {
  const ka = brPhoneKey(a)
  const kb = brPhoneKey(b)
  if (ka && kb) return ka === kb
  const da = onlyDigits(a ?? '')
  const db = onlyDigits(b ?? '')
  return da.length > 0 && da === db
}

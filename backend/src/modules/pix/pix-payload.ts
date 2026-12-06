// Pix "copia e cola" (BR Code no padrão EMV do Banco Central), na versão estática com valor.
// O próprio ArenaHub monta o código com a chave do dono da arena: o cliente paga direto para ele,
// sem gateway e sem taxa. Referência: Manual de Padrões para Iniciação do Pix (BCB).

export interface PixPayloadInput {
  /** Chave Pix já normalizada (ver normalizePixKey). */
  key: string
  /** Nome de quem recebe — até 25 caracteres. */
  receiverName: string
  /** Cidade de quem recebe — até 15 caracteres. */
  city: string
  /** Valor em reais. Sem valor, o cliente digita no app do banco. */
  amount?: number
  /** Identificador da cobrança (só letras e números, até 25). */
  txid?: string
}

const MAX_NAME = 25
const MAX_CITY = 15
const MAX_TXID = 25

/** Campo EMV: id (2) + tamanho (2) + valor. */
function field(id: string, value: string): string {
  if (value.length > 99) throw new Error(`Campo Pix ${id} passa de 99 caracteres`)
  return id + String(value.length).padStart(2, '0') + value
}

/** Tira acentos e caracteres fora do ASCII imprimível, que alguns bancos recusam. */
export function toPixText(value: string, max: number): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim()
}

/** txid do Pix estático: só letras e números; sem referência, o padrão é "***". */
export function toPixTxid(reference?: string): string {
  const clean = (reference ?? '').replace(/[^A-Za-z0-9]/g, '').slice(0, MAX_TXID)
  return clean || '***'
}

/** txid de um checkout: muda a cada código gerado (até 25 letras/números), para cada QR ser único. */
export function checkoutTxid(id: string, now = Date.now()): string {
  return toPixTxid(`${id.replace(/[^A-Za-z0-9]/g, '').slice(-19)}${now.toString(36).slice(-6)}`)
}

/** CRC16-CCITT (polinômio 0x1021, início 0xFFFF), em 4 dígitos hexadecimais maiúsculos. */
export function crc16(payload: string): string {
  let crc = 0xffff
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1
      crc &= 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

export function buildPixPayload(input: PixPayloadInput): string {
  const name = toPixText(input.receiverName, MAX_NAME)
  const city = toPixText(input.city, MAX_CITY)
  if (!input.key) throw new Error('Chave Pix não informada')
  if (!name) throw new Error('Nome do recebedor do Pix não informado')
  if (!city) throw new Error('Cidade do recebedor do Pix não informada')

  const merchantAccount = field('00', 'br.gov.bcb.pix') + field('01', input.key)

  let payload =
    field('00', '01') + // versão do payload
    field('26', merchantAccount) +
    field('52', '0000') + // categoria do recebedor (não informada)
    field('53', '986') // moeda: real

  if (input.amount !== undefined) {
    if (!Number.isFinite(input.amount) || input.amount <= 0) throw new Error('Valor do Pix inválido')
    payload += field('54', input.amount.toFixed(2))
  }

  payload +=
    field('58', 'BR') +
    field('59', name) +
    field('60', city) +
    field('62', field('05', toPixTxid(input.txid)))

  // O CRC é calculado sobre tudo, incluindo o id e o tamanho do próprio campo 63.
  payload += '6304'
  return payload + crc16(payload)
}

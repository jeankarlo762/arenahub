import { afterEach, describe, expect, it, vi } from 'vitest'
import { encryptSecret } from '../../shared/security/crypto'
import { findPaidPayment, isValidWebhookToken } from './asaas-pix.service'
import { pixConfigSchema } from './pix.schema'

const creds = { apiKey: '$aact_test_key', sandbox: true }

function row(token: string | null) {
  return {
    tenantId: 't1',
    asaasApiKeyEnc: encryptSecret('$aact_test_key'),
    asaasSandbox: true,
    asaasAddressKey: 'chave',
    asaasWebhookId: 'wh_1',
    asaasWebhookTokenEnc: token ? encryptSecret(token) : null,
  }
}

function stubPayments(byQrCode: Record<string, { id: string; status: string; value: number }[]>) {
  const fetchMock = vi.fn(async (url: string) => {
    const qr = new URL(url).searchParams.get('pixQrCodeId') ?? ''
    return new Response(JSON.stringify({ data: byQrCode[qr] ?? [] }), { status: 200 })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('isValidWebhookToken', () => {
  const token = 'a'.repeat(64)

  it('aceita só o token gravado ao conectar', () => {
    expect(isValidWebhookToken(row(token), token)).toBe(true)
    expect(isValidWebhookToken(row(token), 'b'.repeat(64))).toBe(false)
    expect(isValidWebhookToken(row(token), token.slice(1))).toBe(false)
  })

  it('recusa aviso sem token ou arena sem webhook', () => {
    expect(isValidWebhookToken(row(token), undefined)).toBe(false)
    expect(isValidWebhookToken(row(null), token)).toBe(false)
  })
})

describe('findPaidPayment (prova do pagamento vem da API do Asaas)', () => {
  it('acha o Pix recebido em qualquer QR Code do checkout', async () => {
    const fetchMock = stubPayments({ qr2: [{ id: 'pay_1', status: 'RECEIVED', value: 30 }] })
    const paid = await findPaidPayment(creds, ['qr1', 'qr2'], 30)
    expect(paid?.id).toBe('pay_1')
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toContain('api-sandbox.asaas.com')
    expect((init.headers as Record<string, string>).access_token).toBe('$aact_test_key')
  })

  it('ignora cobrança ainda pendente, estornada ou com valor menor que o sinal', async () => {
    stubPayments({
      qr1: [
        { id: 'pay_pendente', status: 'PENDING', value: 30 },
        { id: 'pay_estornado', status: 'REFUNDED', value: 30 },
        { id: 'pay_menor', status: 'RECEIVED', value: 10 },
      ],
    })
    expect(await findPaidPayment(creds, ['qr1'], 30)).toBeNull()
  })
})

describe('pixConfigSchema', () => {
  it('trata corpo sem `mode` (tela antiga) como Pix manual', () => {
    const parsed = pixConfigSchema.parse({ keyType: 'EVP', key: 'abc', receiverName: 'Arena', city: 'Tubarao', depositPercent: 30 })
    expect(parsed.mode).toBe('STATIC')
  })

  it('aceita o modo automático sem reenviar a API key', () => {
    const parsed = pixConfigSchema.parse({ mode: 'ASAAS', sandbox: false, depositPercent: 50 })
    expect(parsed).toMatchObject({ mode: 'ASAAS', depositPercent: 50 })
  })
})

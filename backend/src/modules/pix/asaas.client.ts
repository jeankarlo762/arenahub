// Cliente mínimo da API v3 do Asaas, usado com a API key da conta do PRÓPRIO dono da arena (o dinheiro
// cai direto na conta dele). Só o que o Pix do link público precisa: chaves Pix, QR Code com valor e
// prazo, consulta de cobranças, estorno e webhook. Docs: https://docs.asaas.com

const BASE_URL = {
  production: 'https://api.asaas.com/v3',
  sandbox: 'https://api-sandbox.asaas.com/v3',
}

const TIMEOUT_MS = 15_000

export interface AsaasCredentials {
  apiKey: string
  sandbox: boolean
}

/** Erro devolvido pelo Asaas (ou de rede), com a mensagem pronta para mostrar ao dono da arena. */
export class AsaasError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
    this.name = 'AsaasError'
  }
}

async function request<T>(creds: AsaasCredentials, method: string, path: string, body?: unknown): Promise<T> {
  const url = `${creds.sandbox ? BASE_URL.sandbox : BASE_URL.production}${path}`
  let res: Response
  try {
    res = await fetch(url, {
      method,
      headers: {
        access_token: creds.apiKey,
        'Content-Type': 'application/json',
        'User-Agent': 'ArenaHub',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (err) {
    throw new AsaasError(`Não foi possível falar com o Asaas: ${(err as Error).message}`, 502)
  }

  const text = await res.text()
  const data = text ? safeJson(text) : null
  if (!res.ok) {
    if (res.status === 401) throw new AsaasError('API key do Asaas inválida ou sem permissão', 401)
    const errors = (data as { errors?: { description?: string }[] } | null)?.errors
    const message = errors?.map((e) => e.description).filter(Boolean).join(' · ') || `Asaas respondeu ${res.status}`
    throw new AsaasError(message, res.status)
  }
  return data as T
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

interface List<T> {
  data: T[]
  hasMore?: boolean
}

export interface AsaasPixKey {
  id: string
  key: string
  type: string
  status: string
}

/** Chaves Pix ativas da conta (o QR Code precisa de uma delas como recebedora). */
export async function listActivePixKeys(creds: AsaasCredentials): Promise<AsaasPixKey[]> {
  const res = await request<List<AsaasPixKey>>(creds, 'GET', '/pix/addressKeys?status=ACTIVE&limit=20')
  return (res.data ?? []).filter((k) => k.status === 'ACTIVE')
}

/** Nome da conta (o que o banco do cliente mostra como recebedor). */
export async function getAccountName(creds: AsaasCredentials): Promise<string | null> {
  try {
    const res = await request<{ name?: string; companyName?: string; tradingName?: string }>(creds, 'GET', '/myAccount/commercialInfo')
    return res.tradingName || res.companyName || res.name || null
  } catch {
    return null
  }
}

export interface AsaasQrCode {
  id: string
  /** Pix copia e cola. */
  payload: string
  /** QR Code em PNG, base64 (sem o prefixo data:). */
  encodedImage: string
}

/** QR Code com valor fixo, um pagamento só e prazo — depois do prazo o Asaas recusa o Pix. */
export async function createPixQrCode(
  creds: AsaasCredentials,
  input: { addressKey: string; value: number; description: string; expirationSeconds: number; externalReference: string },
): Promise<AsaasQrCode> {
  return request<AsaasQrCode>(creds, 'POST', '/pix/qrCodes/static', {
    addressKey: input.addressKey,
    value: input.value,
    description: input.description.slice(0, 140),
    format: 'ALL',
    expirationSeconds: input.expirationSeconds,
    allowsMultiplePayments: false,
    externalReference: input.externalReference.slice(0, 100),
  })
}

/** Apaga um QR Code ainda não pago (cliente desistiu). Best-effort. */
export async function deletePixQrCode(creds: AsaasCredentials, id: string): Promise<void> {
  await request(creds, 'DELETE', `/pix/qrCodes/static/${encodeURIComponent(id)}`)
}

export interface AsaasPayment {
  id: string
  status: string
  value: number
  billingType?: string
  pixQrCodeId?: string | null
  externalReference?: string | null
}

/** Status de cobrança em que o dinheiro já entrou (Pix cai como RECEIVED). */
export const PAID_STATUSES = new Set(['RECEIVED', 'CONFIRMED'])

/** Cobranças geradas pelos pagamentos de um QR Code estático. */
export async function listPaymentsByQrCode(creds: AsaasCredentials, pixQrCodeId: string): Promise<AsaasPayment[]> {
  const res = await request<List<AsaasPayment>>(creds, 'GET', `/payments?pixQrCodeId=${encodeURIComponent(pixQrCodeId)}&limit=20`)
  return res.data ?? []
}

export async function getPayment(creds: AsaasCredentials, id: string): Promise<AsaasPayment> {
  return request<AsaasPayment>(creds, 'GET', `/payments/${encodeURIComponent(id)}`)
}

/** Estorno total do Pix (horário pago que não pôde ser reservado). */
export async function refundPayment(creds: AsaasCredentials, id: string, description: string): Promise<void> {
  await request(creds, 'POST', `/payments/${encodeURIComponent(id)}/refund`, { description: description.slice(0, 140) })
}

/** Webhook de cobranças apontando para o ArenaHub, autenticado pelo token no header. */
export async function createWebhook(
  creds: AsaasCredentials,
  input: { url: string; email: string; authToken: string },
): Promise<{ id: string }> {
  return request<{ id: string }>(creds, 'POST', '/webhooks', {
    name: 'ArenaHub - reservas pelo link público',
    url: input.url,
    email: input.email,
    enabled: true,
    interrupted: false,
    authToken: input.authToken,
    sendType: 'SEQUENTIALLY',
    events: ['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED'],
  })
}

export async function deleteWebhook(creds: AsaasCredentials, id: string): Promise<void> {
  await request(creds, 'DELETE', `/webhooks/${encodeURIComponent(id)}`)
}

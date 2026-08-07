import { prisma } from '../config/database'
import { encryptSecret, decryptSecret } from '../utils/crypto'

// Integração com o Asaas (pagamentos). A API key da conta RAIZ da MK é
// configurada pelo super admin na aba Integrações (guardada criptografada).
// Modelo: subcontas por arena (dinheiro vai direto pro dono). As funções de
// subconta/cobrança/assinatura entram nas próximas fases; aqui é a fundação
// de configuração + um cliente HTTP autenticado reutilizável.
// Docs: https://docs.asaas.com/  — auth via header `access_token`.

const CONFIG_ID = 'default'
const PROD_URL = 'https://api.asaas.com/v3'
const SANDBOX_URL = 'https://api-sandbox.asaas.com/v3'

async function getRow() {
  return prisma.asaasConfig.findUnique({ where: { id: CONFIG_ID } })
}

async function getApiKey(): Promise<string | null> {
  const row = await getRow()
  if (row?.active === false) return null
  return row?.apiKeyEnc ? decryptSecret(row.apiKeyEnc) : null
}

async function getBaseUrl(): Promise<string> {
  const row = await getRow()
  return row?.sandbox === false ? PROD_URL : SANDBOX_URL
}

// Config pública (sem expor a key) para o painel.
export async function getConfig() {
  const row = await getRow()
  return {
    configured: !!row?.apiKeyEnc,
    sandbox: row?.sandbox ?? true,
    active: row?.active ?? true,
  }
}

export async function setConfig(data: { apiKey?: string; sandbox?: boolean; active?: boolean }) {
  const update: Record<string, unknown> = {}
  if (data.apiKey !== undefined && data.apiKey.trim() !== '') {
    update.apiKeyEnc = encryptSecret(data.apiKey.trim())
  }
  if (data.sandbox !== undefined) update.sandbox = data.sandbox
  if (data.active !== undefined) update.active = data.active
  await prisma.asaasConfig.upsert({
    where: { id: CONFIG_ID },
    create: { id: CONFIG_ID, ...update },
    update,
  })
  return getConfig()
}

export async function isAsaasConfigured(): Promise<boolean> {
  return !!(await getApiKey())
}

// Cliente HTTP autenticado do Asaas. `apiKeyOverride` permite usar a key de uma
// SUBCONTA (arena) em vez da raiz — será usado nas próximas fases (cobranças).
export async function asaasRequest<T = unknown>(
  path: string,
  init: { method?: string; body?: unknown; apiKeyOverride?: string } = {},
): Promise<T> {
  const key = init.apiKeyOverride ?? (await getApiKey())
  if (!key) {
    throw Object.assign(new Error('Asaas não configurado (defina a API key na aba Integrações)'), { statusCode: 400 })
  }
  const baseUrl = await getBaseUrl()
  const res = await fetch(`${baseUrl}${path}`, {
    method: init.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      access_token: key,
    },
    ...(init.body ? { body: JSON.stringify(init.body) } : {}),
  })
  const json = (await res.json().catch(() => ({}))) as T & { errors?: { description?: string }[] }
  if (!res.ok) {
    const msg = json?.errors?.[0]?.description || 'Falha na chamada ao Asaas'
    throw Object.assign(new Error(msg), { statusCode: 502 })
  }
  return json
}

// Testa a API key consultando a conta (endpoint leve /myAccount).
export async function testConnection(): Promise<{ ok: boolean }> {
  await asaasRequest('/myAccount')
  return { ok: true }
}

// ─── Subcontas por arena ─────────────────────────────────────────────────────

export interface SubaccountInput {
  name: string
  email: string
  cpfCnpj: string
  mobilePhone: string
  incomeValue: number
  address: string
  addressNumber: string
  province: string
  postalCode: string
  birthDate?: string // obrigatório p/ CPF
  companyType?: string // p/ CNPJ: MEI | LIMITED | INDIVIDUAL | ASSOCIATION
}

function paymentPublic(row: {
  asaasAccountId: string | null
  asaasWalletId: string | null
  status: string
  asaasApiKeyEnc: string | null
  lastError: string | null
} | null) {
  return {
    configured: !!row?.asaasApiKeyEnc,
    accountId: row?.asaasAccountId ?? null,
    walletId: row?.asaasWalletId ?? null,
    status: row?.status ?? 'PENDING',
    lastError: row?.lastError ?? null,
  }
}

export async function getTenantPayment(tenantId: string) {
  const row = await prisma.tenantPaymentAccount.findUnique({ where: { tenantId } })
  return paymentPublic(row)
}

// apiKey da subconta (para criar cobranças na conta da arena). Null se não criada.
export async function getSubaccountApiKey(tenantId: string): Promise<string | null> {
  const row = await prisma.tenantPaymentAccount.findUnique({ where: { tenantId } })
  return row?.asaasApiKeyEnc ? decryptSecret(row.asaasApiKeyEnc) : null
}

// Cria a subconta Asaas da arena usando a conta RAIZ (CNPJ). Guarda a apiKey
// (devolvida só uma vez) criptografada + walletId.
export async function createSubaccount(tenantId: string, data: SubaccountInput) {
  const existing = await prisma.tenantPaymentAccount.findUnique({ where: { tenantId } })
  if (existing?.asaasApiKeyEnc) {
    throw Object.assign(new Error('Esta arena já tem conta de pagamento criada'), { statusCode: 409 })
  }

  const digits = data.cpfCnpj.replace(/\D/g, '')
  const isCnpj = digits.length === 14
  const body: Record<string, unknown> = {
    name: data.name,
    email: data.email,
    cpfCnpj: digits,
    mobilePhone: data.mobilePhone.replace(/\D/g, ''),
    incomeValue: data.incomeValue,
    address: data.address,
    addressNumber: data.addressNumber,
    province: data.province,
    postalCode: data.postalCode.replace(/\D/g, ''),
    ...(data.birthDate && !isCnpj ? { birthDate: data.birthDate } : {}),
    ...(isCnpj ? { companyType: data.companyType || 'LIMITED' } : {}),
  }

  try {
    const res = await asaasRequest<{ id: string; apiKey: string; walletId: string }>('/accounts', {
      method: 'POST',
      body,
    })
    return paymentPublic(
      await prisma.tenantPaymentAccount.upsert({
        where: { tenantId },
        create: {
          tenantId,
          asaasAccountId: res.id,
          asaasApiKeyEnc: encryptSecret(res.apiKey),
          asaasWalletId: res.walletId,
          status: 'ACTIVE',
        },
        update: {
          asaasAccountId: res.id,
          asaasApiKeyEnc: encryptSecret(res.apiKey),
          asaasWalletId: res.walletId,
          status: 'ACTIVE',
          lastError: null,
        },
      }),
    )
  } catch (err: unknown) {
    const msg = (err as { message?: string }).message ?? 'Falha ao criar subconta'
    await prisma.tenantPaymentAccount.upsert({
      where: { tenantId },
      create: { tenantId, status: 'ERROR', lastError: msg },
      update: { status: 'ERROR', lastError: msg },
    })
    throw err
  }
}

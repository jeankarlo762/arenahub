import api from './axios'

export interface TenantPayment {
  configured: boolean
  walletId: string | null
  status: string // NONE | PENDING | ACTIVE | ERROR
  lastError: string | null
}

export interface TenantPaymentRow {
  tenantId: string
  name: string
  email: string
  payment: TenantPayment
}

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
  birthDate?: string
  companyType?: 'MEI' | 'LIMITED' | 'INDIVIDUAL' | 'ASSOCIATION'
}

export async function listPaymentAccounts(): Promise<TenantPaymentRow[]> {
  const res = await api.get<TenantPaymentRow[]>('/superadmin/payments/accounts')
  return res.data
}

export async function createSubaccount(tenantId: string, input: SubaccountInput): Promise<TenantPayment> {
  const res = await api.post<TenantPayment>(`/superadmin/payments/accounts/${tenantId}`, input)
  return res.data
}

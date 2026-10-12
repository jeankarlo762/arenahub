import api from './axios'

export type ContractStatus = 'DRAFT' | 'SENT' | 'SIGNED' | 'CANCELLED'

export interface Contract {
  id: string
  clientName: string
  clientDocument: string | null
  clientEmail: string | null
  clientPhone: string | null
  clientAddress: string | null
  title: string
  serviceObject: string | null
  monthlyValue: string | number
  paymentDay: number | null
  startDate: string | null
  durationMonths: number | null
  bodyText: string | null
  notes: string | null
  status: ContractStatus
  signed: boolean
  signedAt: string | null
  zapsignToken: string | null
  signUrl: string | null
  signedPdfUrl: string | null
  createdAt: string
  updatedAt: string
}

export interface ContractInput {
  clientName: string
  clientDocument?: string | null
  clientEmail?: string | null
  clientPhone?: string | null
  clientAddress?: string | null
  monthlyValue?: number
  paymentDay?: number | null
  startDate?: string | null
  durationMonths?: number | null
  notes?: string | null
}

export async function listContracts(params?: { status?: string; search?: string }): Promise<Contract[]> {
  const res = await api.get<Contract[]>('/superadmin/contracts', { params })
  return res.data
}

export async function getContract(id: string): Promise<Contract> {
  const res = await api.get<Contract>(`/superadmin/contracts/${id}`)
  return res.data
}

export async function createContract(input: ContractInput): Promise<Contract> {
  const res = await api.post<Contract>('/superadmin/contracts', input)
  return res.data
}

export async function updateContract(id: string, input: ContractInput): Promise<Contract> {
  const res = await api.patch<Contract>(`/superadmin/contracts/${id}`, input)
  return res.data
}

export async function deleteContract(id: string): Promise<void> {
  await api.delete(`/superadmin/contracts/${id}`)
}

export async function sendContract(id: string): Promise<Contract> {
  const res = await api.post<Contract>(`/superadmin/contracts/${id}/send`)
  return res.data
}

// Dá baixa manual no contrato (assinatura física ou fora do fluxo do ZapSign).
export async function markContractSigned(id: string): Promise<Contract> {
  const res = await api.post<Contract>(`/superadmin/contracts/${id}/mark-signed`)
  return res.data
}

// Inativa o contrato (não exclui) e permite reativá-lo depois.
export async function deactivateContract(id: string): Promise<Contract> {
  const res = await api.post<Contract>(`/superadmin/contracts/${id}/deactivate`)
  return res.data
}

export async function reactivateContract(id: string): Promise<Contract> {
  const res = await api.post<Contract>(`/superadmin/contracts/${id}/reactivate`)
  return res.data
}

// Baixa o PDF gerado do contrato (rascunho/preview).
export async function downloadContractPdf(id: string, filename: string): Promise<void> {
  const res = await api.get(`/superadmin/contracts/${id}/pdf`, { responseType: 'blob' })
  const url = window.URL.createObjectURL(res.data as Blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.URL.revokeObjectURL(url)
}

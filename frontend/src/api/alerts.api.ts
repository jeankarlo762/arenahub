import api from './axios'

export interface SystemAlert {
  id: string
  tenantId: string | null
  channel: 'WHATSAPP' | 'EMAIL'
  context: string
  recipient: string | null
  message: string | null
  error: string | null
  resolved: boolean
  createdAt: string
}

export async function listAlerts(): Promise<SystemAlert[]> {
  const res = await api.get<SystemAlert[]>('/settings/alerts')
  return res.data
}

export async function resolveAlert(id: string): Promise<SystemAlert> {
  const res = await api.patch<SystemAlert>(`/settings/alerts/${id}/resolve`)
  return res.data
}

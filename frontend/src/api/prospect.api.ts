import api from './axios'

export type ProspectStatus = 'PROSPECT' | 'CONTACTED' | 'NOT_INTERESTED' | 'CONVERTED'

export interface Prospect {
  id: string
  arenaName: string
  state: string | null
  city: string | null
  address: string | null
  contactName: string | null
  whatsapp: string
  instagram: string | null
  website: string | null
  googleMapsUrl: string | null
  sports: string | null
  courtsInfo: string | null
  currentSystem: string | null
  status: ProspectStatus
  notes: string | null
  createdAt: string
  updatedAt: string
}

export async function listProspects(params?: { status?: string; state?: string; search?: string }): Promise<Prospect[]> {
  const res = await api.get<Prospect[]>('/superadmin/prospects', { params })
  return res.data
}

export async function updateProspectStatus(id: string, status: ProspectStatus): Promise<Prospect> {
  const res = await api.patch<Prospect>(`/superadmin/prospects/${id}/status`, { status })
  return res.data
}

export async function deleteProspect(id: string): Promise<void> {
  await api.delete(`/superadmin/prospects/${id}`)
}

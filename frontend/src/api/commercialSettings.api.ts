import api from './axios'

export interface CommercialSettings {
  id: string
  meetDefaultLink: string | null
}

export interface CommercialMessageTemplate {
  id: string
  key: string
  label: string
  body: string
  updatedAt: string
}

export async function getCommercialSettings(): Promise<CommercialSettings> {
  const res = await api.get<CommercialSettings>('/superadmin/commercial-settings')
  return res.data
}

export async function updateCommercialSettings(meetDefaultLink: string | null): Promise<CommercialSettings> {
  const res = await api.put<CommercialSettings>('/superadmin/commercial-settings', { meetDefaultLink })
  return res.data
}

export async function listMessageTemplates(): Promise<CommercialMessageTemplate[]> {
  const res = await api.get<CommercialMessageTemplate[]>('/superadmin/commercial-message-templates')
  return res.data
}

export async function updateMessageTemplate(key: string, label: string, body: string): Promise<CommercialMessageTemplate> {
  const res = await api.put<CommercialMessageTemplate>(`/superadmin/commercial-message-templates/${key}`, { label, body })
  return res.data
}

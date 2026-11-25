import api from './axios'

export interface WhatsAppConfig {
  confirmation: string
  reminder: string
  owner: string
  ownerNumber: string
}

export async function getWhatsAppConfig(): Promise<WhatsAppConfig> {
  const res = await api.get<WhatsAppConfig>('/settings/whatsapp/config')
  return res.data
}

export async function saveWhatsAppConfig(data: Partial<WhatsAppConfig>): Promise<WhatsAppConfig> {
  const res = await api.put<WhatsAppConfig>('/settings/whatsapp/config', data)
  return res.data
}

// ── Mensagens automáticas (Configurações > Mensagens) ─────────────────

export type WhatsAppTrigger =
  | 'BOOKING_CREATED_PUBLIC'
  | 'BOOKING_CREATED_PANEL'
  | 'BOOKING_REMINDER'
  | 'BOOKING_CANCELLED'
  | 'ROTATING_SIGNUP'
  | 'TOURNAMENT_SIGNUP'

export type WhatsAppRecipient = 'CLIENT' | 'OWNER'

export interface WhatsAppMessage {
  id: string
  name: string
  trigger: WhatsAppTrigger
  recipient: WhatsAppRecipient
  template: string
  active: boolean
  offsetMinutes: number | null
}

export interface WhatsAppTriggerDef {
  key: WhatsAppTrigger
  label: string
  description: string
  offset: boolean
  vars: { key: string; desc: string; sample: string }[]
}

export interface WhatsAppMessagesData {
  messages: WhatsAppMessage[]
  triggers: WhatsAppTriggerDef[]
  ownerNumber: string
}

export type WhatsAppMessageInput = Omit<WhatsAppMessage, 'id'>

export async function listWhatsAppMessages(): Promise<WhatsAppMessagesData> {
  const res = await api.get<WhatsAppMessagesData>('/settings/whatsapp-messages')
  return res.data
}

export async function createWhatsAppMessage(data: WhatsAppMessageInput): Promise<WhatsAppMessage> {
  const res = await api.post<WhatsAppMessage>('/settings/whatsapp-messages', data)
  return res.data
}

export async function updateWhatsAppMessage(id: string, data: WhatsAppMessageInput): Promise<WhatsAppMessage> {
  const res = await api.put<WhatsAppMessage>(`/settings/whatsapp-messages/${id}`, data)
  return res.data
}

export async function deleteWhatsAppMessage(id: string): Promise<void> {
  await api.delete(`/settings/whatsapp-messages/${id}`)
}

export async function saveOwnerNumber(ownerNumber: string): Promise<{ ownerNumber: string }> {
  const res = await api.put<{ ownerNumber: string }>('/settings/whatsapp-owner-number', { ownerNumber })
  return res.data
}

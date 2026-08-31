import api from './axios'

export interface WhatsAppCloudStatus {
  connected: boolean
  method: 'DEVELOPER' | 'COEXISTENCE' | null
  displayPhone: string | null
  status: 'PENDING' | 'ACTIVE' | 'ERROR'
  lastError: string | null
  connectedAt: string | null
}

export async function getWhatsAppCloudStatus(): Promise<WhatsAppCloudStatus> {
  const res = await api.get<WhatsAppCloudStatus>('/settings/whatsapp/cloud/status')
  return res.data
}

export async function saveWhatsAppCloudDeveloper(data: {
  wabaId: string
  phoneNumberId: string
  accessToken: string
}): Promise<WhatsAppCloudStatus> {
  const res = await api.put<WhatsAppCloudStatus>('/settings/whatsapp/cloud/developer', data)
  return res.data
}

export interface EmbeddedSignupParams {
  appId: string
  configId: string
}

export async function getEmbeddedSignupParams(): Promise<EmbeddedSignupParams> {
  const res = await api.get<EmbeddedSignupParams>('/settings/whatsapp/cloud/embedded-signup/params')
  return res.data
}

export async function submitEmbeddedSignupCode(data: {
  code: string
  wabaId: string
  phoneNumberId: string
}): Promise<WhatsAppCloudStatus> {
  const res = await api.post<WhatsAppCloudStatus>('/settings/whatsapp/cloud/embedded-signup/callback', data)
  return res.data
}

export async function disconnectWhatsAppCloud(): Promise<void> {
  await api.post('/settings/whatsapp/cloud/disconnect')
}

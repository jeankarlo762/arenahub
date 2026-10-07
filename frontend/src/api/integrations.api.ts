import api from './axios'

export interface ZapSignConfig {
  configured: boolean
  sandbox: boolean
  active: boolean
}

export async function getZapSignConfig(): Promise<ZapSignConfig> {
  const res = await api.get<ZapSignConfig>('/superadmin/integrations/zapsign')
  return res.data
}

export async function setZapSignConfig(input: {
  apiToken?: string
  sandbox?: boolean
  active?: boolean
}): Promise<ZapSignConfig> {
  const res = await api.put<ZapSignConfig>('/superadmin/integrations/zapsign', input)
  return res.data
}

export interface WhatsAppCloudGlobalConfig {
  configured: boolean
  appId: string | null
  embeddedSignupConfigId: string | null
  active: boolean
}

export async function getWhatsAppCloudGlobalConfig(): Promise<WhatsAppCloudGlobalConfig> {
  const res = await api.get<WhatsAppCloudGlobalConfig>('/superadmin/integrations/whatsapp-cloud')
  return res.data
}

export async function setWhatsAppCloudGlobalConfig(input: {
  appId?: string
  appSecret?: string
  embeddedSignupConfigId?: string
  webhookVerifyToken?: string
  active?: boolean
}): Promise<WhatsAppCloudGlobalConfig> {
  const res = await api.put<WhatsAppCloudGlobalConfig>('/superadmin/integrations/whatsapp-cloud', input)
  return res.data
}

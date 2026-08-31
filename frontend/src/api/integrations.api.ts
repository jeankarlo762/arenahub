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

export interface AsaasConfig {
  configured: boolean
  sandbox: boolean
  active: boolean
}

export async function getAsaasConfig(): Promise<AsaasConfig> {
  const res = await api.get<AsaasConfig>('/superadmin/integrations/asaas')
  return res.data
}

export async function setAsaasConfig(input: {
  apiKey?: string
  sandbox?: boolean
  active?: boolean
}): Promise<AsaasConfig> {
  const res = await api.put<AsaasConfig>('/superadmin/integrations/asaas', input)
  return res.data
}

export async function testAsaas(): Promise<{ ok: boolean }> {
  const res = await api.post<{ ok: boolean }>('/superadmin/integrations/asaas/test')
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

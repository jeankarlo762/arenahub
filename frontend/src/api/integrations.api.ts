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

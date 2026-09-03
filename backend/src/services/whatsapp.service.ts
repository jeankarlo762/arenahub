import * as baileys from './baileys.service'
import * as cloud from './whatsapp-cloud.service'

// Despachante único usado por todo o resto do sistema (confirmações,
// lembretes, boleto de mensalista) — decide por tenant se manda pela API
// oficial (Developer ou Coexistência, ambas via whatsapp-cloud.service) ou
// cai pro Baileys (QR, comportamento de hoje). Mesma assinatura de sempre,
// então nenhum call site precisa saber qual canal está ativo.
export async function sendMessage(tenantId: string, to: string, text: string): Promise<void> {
  // Resolve a config uma vez só — sendCloudMessage reaproveita em vez de
  // consultar o banco de novo pra achar a mesma linha.
  const cloudConfig = await cloud.getActiveTenantConfig(tenantId)
  if (cloudConfig) {
    return cloud.sendCloudMessage(tenantId, to, text, cloudConfig)
  }
  return baileys.sendMessage(tenantId, to, text)
}

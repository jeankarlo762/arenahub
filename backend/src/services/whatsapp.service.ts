import * as baileys from './baileys.service'
import * as cloud from './whatsapp-cloud.service'

// Despachante único usado por todo o resto do sistema (confirmações,
// lembretes, boleto de mensalista) — decide por tenant se manda pela API
// oficial (Developer ou Coexistência, ambas via whatsapp-cloud.service) ou
// cai pro Baileys (QR, comportamento de hoje). Mesma assinatura de sempre,
// então nenhum call site precisa saber qual canal está ativo.
export async function sendMessage(tenantId: string, to: string, text: string): Promise<void> {
  if (await cloud.isCloudConfigured(tenantId)) {
    return cloud.sendCloudMessage(tenantId, to, text)
  }
  return baileys.sendMessage(tenantId, to, text)
}

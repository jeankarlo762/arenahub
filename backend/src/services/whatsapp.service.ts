import * as cloud from './whatsapp-cloud.service'

// Despachante único usado por todo o resto do sistema (confirmações,
// lembretes, boleto de mensalista) — decide por tenant se manda pela API
// oficial (Developer ou Coexistência, ambas via whatsapp-cloud.service) ou
// cai pro Baileys (QR, comportamento de hoje). Mesma assinatura de sempre,
// então nenhum call site precisa saber qual canal está ativo.
//
// Import de baileys.service é dinâmico (só carregado se algum tenant não
// tiver a API oficial configurada) — esse módulo depende de um binário
// nativo (@whiskeysockets/baileys -> whatsapp-rust-bridge) que pode falhar
// em algumas plataformas (ex.: Windows sem toolchain de build). Como
// whatsapp.service é importado por muita coisa (public.routes, reminders,
// etc.), um import estático travaria o servidor inteiro nesses ambientes
// mesmo pra quem nunca usa o canal Baileys.
export async function sendMessage(tenantId: string, to: string, text: string): Promise<void> {
  // Resolve a config uma vez só — sendCloudMessage reaproveita em vez de
  // consultar o banco de novo pra achar a mesma linha.
  const cloudConfig = await cloud.getActiveTenantConfig(tenantId)
  if (cloudConfig) {
    await cloud.sendCloudMessage(tenantId, to, text, cloudConfig)
    return
  }
  const baileys = await import('./baileys.service')
  // baileys.sendMessage retorna { ok, error } (usado por campaign.service.ts,
  // que chama o Baileys direto) — esse despachante genérico continua
  // Promise<void> pra não mudar a assinatura que todo o resto do sistema usa.
  await baileys.sendMessage(tenantId, to, text)
}

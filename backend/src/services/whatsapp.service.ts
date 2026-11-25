import { sendCloudMessage } from './whatsapp-cloud.service'

// Despachante único usado por todo o resto do sistema (confirmações,
// lembretes, aviso ao dono, boleto de mensalista). Todas as notificações saem
// pelo número oficial da plataforma (API oficial da Meta) — a arena não
// conecta WhatsApp nenhum. `tenantId` só identifica a arena nos alertas de
// falha. Mesma assinatura de sempre: nenhum call site precisa mudar.
export async function sendMessage(tenantId: string, to: string, text: string): Promise<void> {
  await sendCloudMessage(tenantId, to, text)
}

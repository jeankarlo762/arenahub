import { logger } from '../shared/config/logger'
import { runReminderCheck } from './whatsapp-messages.service'
import { withJobLock } from '../shared/lib/job-lock'

// Lembretes antes do horário: as mensagens com gatilho "Lembrete antes do
// horário" (Configurações > Mensagens), cada uma com a própria antecedência.
export function startReminderScheduler(): void {
  // Roda a cada 5 minutos.
  setInterval(() => {
    withJobLock('lembretes', runReminderCheck).catch((err) => logger.error({ err }, '[Lembrete] Erro no loop'))
  }, 5 * 60 * 1000)
  logger.info('[Lembrete] Agendador de lembretes iniciado (a cada 5 min)')
}

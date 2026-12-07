import { runReminderCheck } from './whatsapp-messages.service'
import { withJobLock } from '../shared/lib/job-lock'

// Lembretes antes do horário: as mensagens com gatilho "Lembrete antes do
// horário" (Configurações > Mensagens), cada uma com a própria antecedência.
export function startReminderScheduler(): void {
  // Roda a cada 5 minutos.
  setInterval(() => {
    withJobLock('lembretes', runReminderCheck).catch((err) => console.error('[Lembrete] Erro no loop:', err))
  }, 5 * 60 * 1000)
  console.log('[Lembrete] Agendador de lembretes iniciado (a cada 5 min)')
}

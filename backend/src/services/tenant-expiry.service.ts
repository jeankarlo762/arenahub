import { logger } from '../shared/config/logger'
import * as tenantService from './tenant.service'
import { withJobLock } from '../shared/lib/job-lock'

export function startTenantExpiryScheduler(): void {
  // Roda a cada 5 minutos.
  setInterval(() => {
    withJobLock('expiracao-login', () => tenantService.deactivateExpiredTenants()).catch((err) => logger.error({ err }, '[Login temporário] Erro no loop de expiração'))
  }, 5 * 60 * 1000)
  logger.info('[Login temporário] Agendador de expiração iniciado (a cada 5 min)')
}

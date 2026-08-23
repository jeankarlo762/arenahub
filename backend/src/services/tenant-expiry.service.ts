import * as tenantService from './tenant.service'

export function startTenantExpiryScheduler(): void {
  // Roda a cada 5 minutos.
  setInterval(() => {
    tenantService.deactivateExpiredTenants().catch((err) => console.error('[Login temporário] Erro no loop de expiração:', err))
  }, 5 * 60 * 1000)
  console.log('[Login temporário] Agendador de expiração iniciado (a cada 5 min)')
}

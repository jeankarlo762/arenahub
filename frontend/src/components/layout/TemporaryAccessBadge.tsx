import { useEffect, useState } from 'react'
import { Clock } from 'lucide-react'
import { useAuthStore } from '../../store/auth.store'
import { formatExpiryLabel } from '../../utils/format'

// Mostra "acesso temporário — expira em Xh" pro usuário logado numa arena
// com login temporário (trialExpiresAt). Some sozinho quando a arena não
// tem prazo (permanente) ou pro SUPERADMIN (sem tenant). Recalcula a cada
// minuto só pro texto acompanhar o relógio — o bloqueio de acesso em si já
// acontece no backend (tenant.active vira false) assim que expira de fato.
export function TemporaryAccessBadge() {
  const trialExpiresAt = useAuthStore((s) => s.user?.tenantTrialExpiresAt)
  const [, forceTick] = useState(0)

  useEffect(() => {
    if (!trialExpiresAt) return
    const id = setInterval(() => forceTick((n) => n + 1), 60_000)
    return () => clearInterval(id)
  }, [trialExpiresAt])

  if (!trialExpiresAt) return null

  return (
    <span
      className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800/60"
      title="Este acesso é temporário — fale com o suporte para torná-lo permanente"
    >
      <Clock size={12} />
      Acesso temporário — {formatExpiryLabel(trialExpiresAt)}
    </span>
  )
}

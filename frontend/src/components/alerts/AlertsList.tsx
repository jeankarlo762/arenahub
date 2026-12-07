import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { AlertTriangle, Check } from 'lucide-react'
import * as alertsApi from '../../api/alerts.api'
import type { SystemAlert } from '../../api/alerts.api'
import { Spinner } from '../ui/Spinner'
import { Button } from '../ui/Button'
import { errMsg } from '../../utils/apiError'

const CHANNEL_STYLES: Record<SystemAlert['channel'], string> = {
  WHATSAPP: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400',
  EMAIL: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400',
}

const CHANNEL_LABELS: Record<SystemAlert['channel'], string> = {
  WHATSAPP: 'WhatsApp',
  EMAIL: 'E-mail',
}

function AlertRow({ alert, onResolved }: { alert: SystemAlert; onResolved: (id: string) => void }) {
  const [resolving, setResolving] = useState(false)

  async function handleResolve() {
    setResolving(true)
    try {
      await alertsApi.resolveAlert(alert.id)
      toast.success('Alerta marcado como resolvido')
      onResolved(alert.id)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao resolver alerta')
    } finally {
      setResolving(false)
    }
  }

  return (
    <div className="border border-border rounded-xl bg-white p-4 flex flex-col gap-2">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${CHANNEL_STYLES[alert.channel] ?? CHANNEL_STYLES.EMAIL}`}>
            {CHANNEL_LABELS[alert.channel] ?? alert.channel}
          </span>
          <span className="text-xs text-fg-muted dark:text-fg-muted">{alert.context}</span>
        </div>
        <span className="text-xs text-fg-muted dark:text-fg-muted shrink-0 whitespace-nowrap">
          {new Date(alert.createdAt).toLocaleString('pt-BR')}
        </span>
      </div>

      {alert.recipient && (
        <p className="text-sm text-fg">
          <span className="text-fg-muted dark:text-fg-muted">Destinatário:</span> {alert.recipient}
        </p>
      )}

      {alert.error && (
        <p className="text-sm text-tone-red-solid dark:text-red-400 bg-tone-red-bg dark:bg-red-900/10 rounded-lg px-3 py-2">
          {alert.error}
        </p>
      )}

      <div className="flex justify-end">
        <Button variant="ghost" size="sm" onClick={handleResolve} loading={resolving}>
          <Check size={14} /> Marcar como resolvido
        </Button>
      </div>
    </div>
  )
}

export function AlertsList() {
  const [alerts, setAlerts] = useState<SystemAlert[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await alertsApi.listAlerts()
      setAlerts(data)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao carregar alertas')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  function handleResolved(id: string) {
    setAlerts((prev) => prev.filter((a) => a.id !== id))
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 gap-3">
        <Spinner size="md" />
        <span className="text-sm text-fg-muted dark:text-fg-muted">Carregando...</span>
      </div>
    )
  }

  if (alerts.length === 0) {
    return (
      <div className="py-16 text-center">
        <AlertTriangle size={40} className="mx-auto text-gray-300 dark:text-fg-muted mb-3" />
        <p className="text-fg-muted dark:text-fg-muted text-sm">Nenhum alerta pendente</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {alerts.map((a) => (
        <AlertRow key={a.id} alert={a} onResolved={handleResolved} />
      ))}
    </div>
  )
}

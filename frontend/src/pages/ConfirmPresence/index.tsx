import { useEffect, useState, useCallback } from 'react'
import { useParams } from 'react-router-dom'
import { CheckCircle, XCircle } from 'lucide-react'
import toast from 'react-hot-toast'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { MTLogo } from '../../components/ui/MTLogo'
import { publicApi } from '../../api/public.api'

interface PresenceInfo {
  customerName: string
  courtName: string
  date: string
  startTime: string
  endTime: string
  status: string
  confirmed: boolean
}

type Result = 'confirmed' | 'no_show' | 'cancelled' | 'completed' | null

function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

export default function ConfirmPresencePage() {
  const { id } = useParams<{ id: string }>()
  const [loading, setLoading] = useState(true)
  const [info, setInfo] = useState<PresenceInfo | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [networkError, setNetworkError] = useState(false)
  const [retryKey, setRetryKey] = useState(0)
  const [submitting, setSubmitting] = useState<'yes' | 'no' | null>(null)
  const [result, setResult] = useState<Result>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setNotFound(false)
    setNetworkError(false)
    try {
      const res = await publicApi.get<PresenceInfo>(`/public/presence/${id}`)
      setInfo(res.data)
      // Estado já definido anteriormente
      if (res.data.status === 'NO_SHOW') setResult('no_show')
      else if (res.data.status === 'CANCELLED') setResult('cancelled')
      else if (res.data.status === 'COMPLETED') setResult('completed')
      else if (res.data.confirmed) setResult('confirmed')
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status
      if (status === 404) setNotFound(true)
      else setNetworkError(true)
    } finally {
      setLoading(false)
    }
  }, [id, retryKey])

  useEffect(() => { load() }, [load])

  async function respond(confirm: boolean) {
    setSubmitting(confirm ? 'yes' : 'no')
    try {
      const res = await publicApi.post<{ result: Result }>(`/public/presence/${id}`, { confirm })
      setResult(res.data.result)
    } catch {
      toast.error('Não foi possível registrar sua resposta. Tente novamente.')
    } finally {
      setSubmitting(null)
    }
  }

  const STATE: Record<Exclude<Result, null>, { title: string; text: string; ok: boolean }> = {
    confirmed: { title: 'Presença confirmada!', text: 'Te esperamos no horário. Até lá!', ok: true },
    no_show: { title: 'Agendamento cancelado', text: 'Tudo bem! O horário foi liberado. Esperamos você numa próxima.', ok: false },
    cancelled: { title: 'Este agendamento foi cancelado', text: 'Não é mais possível confirmar presença para este horário.', ok: false },
    completed: { title: 'Este agendamento já ocorreu', text: 'Não é mais possível confirmar presença para este horário.', ok: true },
  }
  const done = result ? STATE[result] : null

  return (
    <div className="dark min-h-screen bg-background text-fg flex flex-col items-center justify-center gap-6 p-4">
      <div className="w-full max-w-[480px] bg-surface rounded-[20px] border border-border p-7 flex flex-col gap-4">
        {loading ? (
          <div className="flex justify-center py-10"><Spinner size="lg" className="text-orange-500" /></div>
        ) : networkError ? (
          <div className="text-center py-6">
            <XCircle size={40} className="mx-auto text-fg-muted mb-3" />
            <p className="text-fg font-semibold">Erro de conexão</p>
            <p className="text-sm text-fg-muted mt-1">Não foi possível conectar ao servidor. Tente novamente em instantes.</p>
            <Button className="mt-4" onClick={() => setRetryKey((k) => k + 1)}>
              Tentar novamente
            </Button>
          </div>
        ) : notFound ? (
          <div className="text-center py-6">
            <XCircle size={40} className="mx-auto text-fg-muted mb-3" />
            <p className="text-fg font-semibold">Agendamento não encontrado</p>
            <p className="text-sm text-fg-muted mt-1">O link pode ter expirado ou o agendamento foi removido.</p>
          </div>
        ) : (
          <>
            <p className="text-sm font-semibold text-fg">Confirmação de presença</p>
            <h1 className="text-2xl font-semibold tracking-tight text-fg leading-tight">
              {done ? done.title : 'Você vem jogar?'}
            </h1>
            <p className="text-sm text-fg">
              {info?.courtName} · {info && formatDate(info.date)} · {info?.startTime} às {info?.endTime}
            </p>
            <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
              <div className="min-w-0">
                <p className="text-sm font-medium text-fg truncate">{info?.customerName}</p>
                <p className="text-xs text-fg-muted">{done ? done.text : 'Responda para a arena se organizar.'}</p>
              </div>
              {done ? (
                <Badge label={result === 'confirmed' ? 'Confirmada' : result === 'completed' ? 'Concluída' : 'Cancelada'} variant={done.ok ? 'green' : 'gray'} />
              ) : (
                <Badge label="Aguardando" variant="yellow" />
              )}
            </div>
            {!done && (
              <div className="flex flex-col gap-2">
                <Button size="lg" className="w-full" onClick={() => respond(true)} disabled={submitting !== null} loading={submitting === 'yes'}>
                  {submitting !== 'yes' && <CheckCircle size={18} />}
                  Sim, confirmo presença
                </Button>
                <Button variant="secondary" size="lg" className="w-full" onClick={() => respond(false)} disabled={submitting !== null} loading={submitting === 'no'}>
                  {submitting !== 'no' && <XCircle size={18} />}
                  Não vou conseguir ir
                </Button>
                <p className="text-center text-xs text-fg-muted mt-1">Se não puder ir, o horário volta para a agenda.</p>
              </div>
            )}
          </>
        )}
      </div>
      <div className="flex items-center gap-2 text-xs text-fg-muted">
        Lembrete enviado por <MTLogo size="xs" />
      </div>
    </div>
  )
}

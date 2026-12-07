import { useEffect, useState, useCallback } from 'react'
import { useParams } from 'react-router-dom'
import { CheckCircle, XCircle, CalendarDays, Clock, MapPin } from 'lucide-react'
import toast from 'react-hot-toast'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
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

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-surface rounded-xl shadow-card border border-border overflow-hidden">
        {/* Header */}
        <div className="bg-rail px-6 py-6 text-center flex flex-col items-center gap-2">
          <div className="bg-white rounded-lg px-2 py-1 flex">
            <span className="font-black italic text-lg text-primary-500 tracking-[-0.05em] leading-none select-none">MK</span>
          </div>
          <p className="text-rail-fg font-extrabold italic text-xl tracking-tight">ArenaHub</p>
          <p className="text-rail-muted text-sm">Confirmação de presença</p>
        </div>

        <div className="p-6">
          {loading ? (
            <div className="flex justify-center py-10"><Spinner size="lg" className="text-primary-500" /></div>
          ) : networkError ? (
            <div className="text-center py-8">
              <XCircle size={44} className="mx-auto text-fg-muted mb-3" />
              <p className="text-fg font-bold italic">Erro de conexão</p>
              <p className="text-sm text-fg-muted mt-1">Não foi possível conectar ao servidor. Tente novamente em instantes.</p>
              <Button className="mt-4" onClick={() => setRetryKey((k) => k + 1)}>
                Tentar novamente
              </Button>
            </div>
          ) : notFound ? (
            <div className="text-center py-8">
              <XCircle size={44} className="mx-auto text-fg-muted mb-3" />
              <p className="text-fg font-bold italic">Agendamento não encontrado</p>
              <p className="text-sm text-fg-muted mt-1">O link pode ter expirado ou o agendamento foi removido.</p>
            </div>
          ) : (
            <>
              {/* Detalhes */}
              <div className="mb-5">
                <p className="text-fg-muted text-sm">Olá, <span className="font-semibold text-fg">{info?.customerName}</span>!</p>
                <div className="mt-4 flex flex-col gap-2.5 bg-surface-hover rounded-[10px] p-4">
                  <div className="flex items-center gap-2 text-sm text-fg">
                    <MapPin size={15} className="text-primary-500 shrink-0" /> {info?.courtName}
                  </div>
                  <div className="flex items-center gap-2 text-sm text-fg">
                    <CalendarDays size={15} className="text-primary-500 shrink-0" /> {info && formatDate(info.date)}
                  </div>
                  <div className="flex items-center gap-2 text-sm text-fg">
                    <Clock size={15} className="text-primary-500 shrink-0" /> {info?.startTime} às {info?.endTime}
                  </div>
                </div>
              </div>

              {/* Resultado ou botões */}
              {result === 'confirmed' ? (
                <div className="text-center py-4 bg-tone-green-bg rounded-[10px]">
                  <CheckCircle size={40} className="mx-auto text-tone-green-fg mb-2" />
                  <p className="text-tone-green-fg font-bold italic">Presença confirmada!</p>
                  <p className="text-sm text-tone-green-fg mt-1">Te esperamos no horário. Até lá! 👋</p>
                </div>
              ) : result === 'no_show' ? (
                <div className="text-center py-4 bg-surface-hover rounded-[10px]">
                  <XCircle size={40} className="mx-auto text-fg-muted mb-2" />
                  <p className="text-fg font-bold italic">Agendamento cancelado</p>
                  <p className="text-sm text-fg-muted mt-1">Tudo bem! O horário foi liberado. Esperamos você numa próxima. 🙌</p>
                </div>
              ) : result === 'cancelled' ? (
                <div className="text-center py-4 bg-surface-hover rounded-[10px]">
                  <XCircle size={40} className="mx-auto text-fg-muted mb-2" />
                  <p className="text-fg font-bold italic">Este agendamento foi cancelado</p>
                  <p className="text-sm text-fg-muted mt-1">Não é mais possível confirmar presença para este horário.</p>
                </div>
              ) : result === 'completed' ? (
                <div className="text-center py-4 bg-surface-hover rounded-[10px]">
                  <CheckCircle size={40} className="mx-auto text-fg-muted mb-2" />
                  <p className="text-fg font-bold italic">Este agendamento já ocorreu</p>
                  <p className="text-sm text-fg-muted mt-1">Não é mais possível confirmar presença para este horário.</p>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <p className="text-center text-sm text-fg-muted mb-1">Você vai comparecer?</p>
                  <Button size="lg" className="w-full" onClick={() => respond(true)} disabled={submitting !== null} loading={submitting === 'yes'}>
                    {submitting !== 'yes' && <CheckCircle size={18} />}
                    Sim, vou comparecer
                  </Button>
                  <Button variant="secondary" size="lg" className="w-full" onClick={() => respond(false)} disabled={submitting !== null} loading={submitting === 'no'}>
                    {submitting !== 'no' && <XCircle size={18} />}
                    Não poderei ir
                  </Button>
                </div>
              )}
            </>
          )}
        </div>

        <div className="border-t border-border py-3 text-center">
          <p className="text-xs text-fg-muted">Powered by <span className="font-semibold text-fg">ArenaHub</span></p>
        </div>
      </div>
    </div>
  )
}

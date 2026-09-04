import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval, isSameMonth, isSameDay, format, addMonths,
} from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, Video, Copy, ExternalLink } from 'lucide-react'
import { SuperAdminLayout } from '../SuperAdminLayout'
import { Spinner } from '../../../components/ui/Spinner'
import { Button } from '../../../components/ui/Button'
import { Input } from '../../../components/ui/Input'
import { Modal } from '../../../components/ui/Modal'
import { cn } from '../../../utils/cn'
import * as pipelineApi from '../../../api/pipeline.api'
import * as commercialApi from '../../../api/commercialSettings.api'
import { errMsg } from '../../../utils/apiError'

function renderTemplate(body: string, vars: Record<string, string>): string {
  return body.replace(/\{(\w+)\}/g, (match, key: string) => vars[key] ?? match)
}

export default function DeliveryCalendarPage() {
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  const [deliveries, setDeliveries] = useState<pipelineApi.ScheduledDelivery[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<pipelineApi.ScheduledDelivery | null>(null)
  const [meetLinkDraft, setMeetLinkDraft] = useState('')
  const [savingLink, setSavingLink] = useState(false)
  const [inviteTemplate, setInviteTemplate] = useState<string | null>(null)

  const rangeStart = useMemo(() => startOfWeek(startOfMonth(month), { weekStartsOn: 0 }), [month])
  const rangeEnd = useMemo(() => endOfWeek(endOfMonth(month), { weekStartsOn: 0 }), [month])
  const days = useMemo(() => eachDayOfInterval({ start: rangeStart, end: rangeEnd }), [rangeStart, rangeEnd])

  useEffect(() => {
    setLoading(true)
    pipelineApi.listDeliveries(rangeStart.toISOString(), rangeEnd.toISOString())
      .then(setDeliveries)
      .catch(() => toast.error('Erro ao carregar entregas agendadas'))
      .finally(() => setLoading(false))
  }, [rangeStart, rangeEnd])

  useEffect(() => {
    commercialApi.listMessageTemplates()
      .then((list) => setInviteTemplate(list.find((t) => t.key === 'DELIVERY_INVITE')?.body ?? null))
      .catch(() => {})
  }, [])

  function openEvent(delivery: pipelineApi.ScheduledDelivery) {
    setSelected(delivery)
    setMeetLinkDraft(delivery.deliveryMeetLink ?? '')
  }

  async function handleSaveMeetLink() {
    if (!selected) return
    setSavingLink(true)
    try {
      const updated = await pipelineApi.scheduleDelivery(selected.id, selected.scheduledDeliveryAt, meetLinkDraft || undefined)
      setDeliveries((prev) => prev.map((d) => (d.id === updated.id
        ? { ...d, deliveryMeetLink: updated.deliveryMeetLink }
        : d)))
      setSelected((s) => (s ? { ...s, deliveryMeetLink: updated.deliveryMeetLink } : s))
      toast.success('Link do Meet salvo')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao salvar link')
    } finally {
      setSavingLink(false)
    }
  }

  function handleCopyMessage() {
    if (!selected) return
    if (!inviteTemplate) {
      toast.error('Cadastre a mensagem de convite em Comercial > Configurações')
      return
    }
    const date = new Date(selected.scheduledDeliveryAt)
    const text = renderTemplate(inviteTemplate, {
      arena: selected.arenaName,
      dono: selected.ownerName ?? selected.arenaName,
      data: format(date, "dd/MM/yyyy"),
      hora: format(date, 'HH:mm'),
      meetLink: meetLinkDraft || selected.deliveryMeetLink || '',
    })
    navigator.clipboard.writeText(text)
      .then(() => toast.success('Mensagem copiada'))
      .catch(() => toast.error('Não foi possível copiar'))
  }

  return (
    <SuperAdminLayout
      title="Calendário de entregas"
      subtitle="Entregas agendadas no Pipeline — cada compromisso vem do agendamento feito na etapa Pronto para entrega"
      action={
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setMonth((m) => addMonths(m, -1))}><ChevronLeft size={16} /></Button>
          <span className="text-sm font-semibold text-gray-700 dark:text-gray-200 capitalize min-w-[140px] text-center">
            {format(month, 'MMMM yyyy', { locale: ptBR })}
          </span>
          <Button variant="secondary" size="sm" onClick={() => setMonth((m) => addMonths(m, 1))}><ChevronRight size={16} /></Button>
        </div>
      }
    >
      {loading ? (
        <div className="flex items-center justify-center py-16"><Spinner size="md" /></div>
      ) : (
        <div className="grid grid-cols-7 gap-px bg-gray-200 dark:bg-gray-700 rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700">
          {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((d) => (
            <div key={d} className="bg-gray-50 dark:bg-gray-800 text-center text-xs font-semibold text-gray-500 py-2">{d}</div>
          ))}
          {days.map((day) => {
            const dayDeliveries = deliveries.filter((d) => isSameDay(new Date(d.scheduledDeliveryAt), day))
            return (
              <div
                key={day.toISOString()}
                className={cn(
                  'bg-white dark:bg-gray-900 min-h-[100px] p-1.5 flex flex-col gap-1',
                  !isSameMonth(day, month) && 'opacity-40',
                  isSameDay(day, new Date()) && 'ring-1 ring-inset ring-orange-400',
                )}
              >
                <span className="text-xs text-gray-400">{format(day, 'd')}</span>
                {dayDeliveries.map((d) => (
                  <button
                    key={d.id}
                    onClick={() => openEvent(d)}
                    className="text-left text-[11px] font-medium bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300 rounded px-1.5 py-1 truncate hover:bg-orange-200 dark:hover:bg-orange-900/50 transition-colors"
                    title={`Entrega ${d.arenaName} - MK`}
                  >
                    {format(new Date(d.scheduledDeliveryAt), 'HH:mm')} {d.arenaName}
                  </button>
                ))}
              </div>
            )
          })}
        </div>
      )}

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? `Entrega ${selected.arenaName} - MK` : ''}
        size="sm"
      >
        {selected && (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-gray-600 dark:text-gray-300">
              {format(new Date(selected.scheduledDeliveryAt), "dd/MM/yyyy 'às' HH:mm")}
            </p>

            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                <Video size={14} /> Link da reunião (Meet)
              </label>
              <div className="flex gap-2">
                <Input value={meetLinkDraft} onChange={(e) => setMeetLinkDraft(e.target.value)} placeholder="https://meet.google.com/..." className="flex-1" />
                <Button size="sm" onClick={handleSaveMeetLink} loading={savingLink}>Salvar</Button>
              </div>
              {meetLinkDraft && (
                <a href={meetLinkDraft} target="_blank" rel="noreferrer" className="text-xs text-orange-600 hover:text-orange-700 inline-flex items-center gap-1 mt-1 self-start">
                  Abrir link <ExternalLink size={11} />
                </a>
              )}
            </div>

            <Button variant="secondary" size="sm" onClick={handleCopyMessage} className="self-start">
              <Copy size={14} /> Copiar mensagem ao cliente
            </Button>

            <Link to="/superadmin/pipeline" className="text-xs text-gray-400 hover:text-orange-600 self-start">
              Ver no Pipeline →
            </Link>
          </div>
        )}
      </Modal>
    </SuperAdminLayout>
  )
}

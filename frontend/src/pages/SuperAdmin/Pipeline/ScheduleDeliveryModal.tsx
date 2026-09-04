import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Modal } from '../../../components/ui/Modal'
import { Button } from '../../../components/ui/Button'
import { PipelineLead } from '../../../types/pipeline'
import * as pipelineApi from '../../../api/pipeline.api'
import { getCommercialSettings } from '../../../api/commercialSettings.api'

function errMsg(err: unknown): string | undefined {
  return err && typeof err === 'object' && 'response' in err
    ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
    : undefined
}

export function ScheduleDeliveryModal({ open, lead, onClose, onUpdated }: {
  open: boolean
  lead: PipelineLead | null
  onClose: () => void
  onUpdated: (lead: PipelineLead) => void
}) {
  const [value, setValue] = useState('')
  const [meetLink, setMeetLink] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open || !lead) return
    setValue(lead.scheduledDeliveryAt ? lead.scheduledDeliveryAt.slice(0, 16) : '')
    if (lead.deliveryMeetLink) {
      setMeetLink(lead.deliveryMeetLink)
    } else {
      getCommercialSettings().then((s) => setMeetLink(s.meetDefaultLink ?? '')).catch(() => {})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lead?.id])

  if (!lead) return null

  async function handleSave() {
    if (!lead || !value) return
    setLoading(true)
    try {
      const updated = await pipelineApi.scheduleDelivery(lead.id, new Date(value).toISOString(), meetLink || undefined)
      onUpdated(updated)
      toast.success('Entrega agendada')
      onClose()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao agendar entrega')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Agendar entrega — ${lead.arenaName}`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button onClick={handleSave} loading={loading} disabled={!value}>Agendar</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Data e hora da entrega</label>
          <input
            type="datetime-local"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-400"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Link da reunião (Meet)</label>
          <input
            type="url"
            value={meetLink}
            onChange={(e) => setMeetLink(e.target.value)}
            placeholder="https://meet.google.com/..."
            className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-400"
          />
        </div>
      </div>
    </Modal>
  )
}

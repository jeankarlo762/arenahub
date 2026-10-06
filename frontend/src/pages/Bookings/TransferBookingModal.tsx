import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { ArrowRightLeft } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Select } from '../../components/ui/Select'
import type { Booking } from '../../types/booking'
import type { Court } from '../../types/court'
import * as bookingsApi from '../../api/bookings.api'
import { formatDate } from '../../utils/date'
import { errMsg } from '../../utils/apiError'

interface TransferBookingModalProps {
  open: boolean
  onClose: () => void
  onSuccess: () => void
  booking: Booking | null
  courts: Court[]
}

// Move um agendamento para outra quadra, mantendo data, horário e cliente.
// O backend valida conflito de horário, locação fixa e horário de funcionamento
// da quadra de destino — a mensagem de erro dele é exibida aqui.
export function TransferBookingModal({ open, onClose, onSuccess, booking, courts }: TransferBookingModalProps) {
  const [targetCourtId, setTargetCourtId] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) {
      setTargetCourtId('')
      setError('')
    }
  }, [open])

  if (!booking) return null

  const options = courts
    .filter((c) => c.active && c.id !== booking.courtId)
    .map((c) => ({ value: c.id, label: c.name }))

  async function handleConfirm() {
    if (!booking || !targetCourtId) return
    setSaving(true)
    setError('')
    try {
      await bookingsApi.transferBooking(booking.id, targetCourtId)
      const target = courts.find((c) => c.id === targetCourtId)
      toast.success(`Agendamento transferido para ${target?.name ?? 'a nova quadra'}`)
      onSuccess()
      onClose()
    } catch (err) {
      setError(errMsg(err) ?? 'Erro ao transferir agendamento')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Transferir agendamento"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button onClick={handleConfirm} loading={saving} disabled={!targetCourtId}>
            <ArrowRightLeft size={14} /> Transferir
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="rounded-lg bg-gray-50 dark:bg-gray-800 p-3 text-sm">
          <p className="font-medium text-gray-900 dark:text-gray-100">{booking.customerName}</p>
          <p className="text-gray-500 dark:text-gray-400 text-xs mt-0.5">
            {formatDate(booking.date)} · {booking.startTime} – {booking.endTime}
          </p>
          <p className="text-gray-500 dark:text-gray-400 text-xs">
            Quadra atual: <span className="font-medium text-gray-700 dark:text-gray-300">{booking.court?.name ?? '—'}</span>
          </p>
        </div>

        {options.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Não há outra quadra ativa disponível para transferir este agendamento.
          </p>
        ) : (
          <Select
            label="Transferir para a quadra"
            placeholder="Selecione a quadra de destino"
            options={options}
            value={targetCourtId}
            onChange={(e) => { setTargetCourtId(e.target.value); setError('') }}
          />
        )}

        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </Modal>
  )
}

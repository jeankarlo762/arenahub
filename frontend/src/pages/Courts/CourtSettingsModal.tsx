import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { CalendarDays, Clock3 } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import type { Court } from '../../types/court'
import * as courtsApi from '../../api/courts.api'
import { WEEKDAY_LABELS } from '../../constants/shared'
import { formatCurrency } from '../../utils/format'

const ALL_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6]

function parseEnabledWeekdays(raw: string): number[] {
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((d): d is number => ALL_WEEKDAYS.includes(d)) : []
  } catch {
    return []
  }
}

interface CourtSettingsModalProps {
  open: boolean
  onClose: () => void
  court: Court
  onSuccess: () => void
}

// Duração, valor, faixas de horário e intervalo de cada quadra ficam em
// Configurações → Horários (CourtHoursSection). Aqui só os dias da semana.
export function CourtSettingsModal({ open, onClose, court, onSuccess }: CourtSettingsModalProps) {
  const [saving, setSaving] = useState(false)
  const [enabledWeekdays, setEnabledWeekdays] = useState<number[]>(ALL_WEEKDAYS)

  useEffect(() => {
    if (!open) return
    const restrictedWeekdays = parseEnabledWeekdays(court.enabledWeekdays)
    setEnabledWeekdays(restrictedWeekdays.length > 0 ? restrictedWeekdays : ALL_WEEKDAYS)
  }, [open, court.enabledWeekdays])

  function toggleWeekday(day: number) {
    setEnabledWeekdays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)))
  }

  async function handleSave() {
    if (enabledWeekdays.length === 0) { toast.error('Selecione ao menos um dia da semana'); return }
    setSaving(true)
    try {
      // Todos os 7 dias marcados = "sem restrição" — manda vazio.
      const allWeekdaysSelected = enabledWeekdays.length === ALL_WEEKDAYS.length
      await courtsApi.updateCourt(court.id, { enabledWeekdays: allWeekdaysSelected ? [] : enabledWeekdays })
      toast.success('Configurações salvas')
      onSuccess()
      onClose()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
      toast.error(msg ?? 'Erro ao salvar configurações')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Configurações — ${court.name}`}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button onClick={handleSave} loading={saving}>Salvar</Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <div className="flex gap-2.5 rounded-lg bg-surface-hover border border-border px-3 py-2.5 text-xs text-fg-muted">
          <Clock3 size={14} className="shrink-0 mt-0.5" />
          <p>
            Hoje: {court.slotMinutes} min por {formatCurrency(Number(court.pricePerSlot))}. Duração, valor e as faixas de horário
            (intervalo, preço por faixa, promoção e limpeza) ficam em <strong>Configurações → Horários</strong>.
          </p>
        </div>

        {/* Dias da semana em que esta quadra funciona */}
        <div>
          <p className="text-sm font-semibold text-fg mb-1 flex items-center gap-1.5">
            <CalendarDays size={15} /> Dias da semana
          </p>
          <p className="text-xs text-fg-muted mb-3">
            A quadra só abre nos dias marcados abaixo.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {WEEKDAY_LABELS.map((label, day) => (
              <button
                key={day}
                type="button"
                onClick={() => toggleWeekday(day)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                  enabledWeekdays.includes(day)
                    ? 'bg-orange-500 border-orange-500 text-white'
                    : 'bg-surface border-border text-fg-muted hover:border-primary-500/40'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  )
}

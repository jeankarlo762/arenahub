import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { Clock3, CalendarDays } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import type { Court } from '../../types/court'
import * as courtsApi from '../../api/courts.api'
import * as settingsApi from '../../api/settings.api'
import type { Shift } from '../../api/settings.api'
import { WEEKDAY_LABELS } from '../../constants/shared'
import { formatCurrency } from '../../utils/format'

const ALL_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6]

function parseEnabledShiftKeys(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string' && k.length > 0) : []
  } catch {
    return []
  }
}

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

export function CourtSettingsModal({ open, onClose, court, onSuccess }: CourtSettingsModalProps) {
  const [pricePerSlot, setPricePerSlot] = useState(String(Number(court.pricePerSlot)))
  const [slotMinutes, setSlotMinutes] = useState(String(court.slotMinutes))
  const [slotInterval, setSlotInterval] = useState(court.slotInterval ? String(court.slotInterval) : '')
  const [saving, setSaving] = useState(false)

  const [shifts, setShifts] = useState<Shift[]>([])
  const [shiftsLoading, setShiftsLoading] = useState(false)
  // [] = sem restrição (todos os turnos ativos valem) — mesmo significado do
  // "[]" vindo da API, mas aqui já resolvido pras chaves realmente ativas.
  const [enabledShiftKeys, setEnabledShiftKeys] = useState<string[]>([])
  const [enabledWeekdays, setEnabledWeekdays] = useState<number[]>(ALL_WEEKDAYS)

  useEffect(() => {
    if (!open) return
    setPricePerSlot(String(Number(court.pricePerSlot)))
    setSlotMinutes(String(court.slotMinutes))
    setSlotInterval(court.slotInterval ? String(court.slotInterval) : '')
    const restrictedWeekdays = parseEnabledWeekdays(court.enabledWeekdays)
    setEnabledWeekdays(restrictedWeekdays.length > 0 ? restrictedWeekdays : ALL_WEEKDAYS)
    setShiftsLoading(true)
    settingsApi.getShifts()
      .then((data) => {
        setShifts(data)
        const restricted = parseEnabledShiftKeys(court.enabledShiftKeys)
        // Sem restrição salva = todos os turnos ATIVOS aparecem marcados.
        setEnabledShiftKeys(restricted.length > 0 ? restricted : data.filter((s) => s.active).map((s) => s.key))
      })
      .catch(() => toast.error('Erro ao carregar os turnos'))
      .finally(() => setShiftsLoading(false))
  }, [open, court.pricePerSlot, court.slotMinutes, court.slotInterval, court.enabledShiftKeys, court.enabledWeekdays])

  function toggleShift(key: string) {
    setEnabledShiftKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]))
  }

  function toggleWeekday(day: number) {
    setEnabledWeekdays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)))
  }

  async function handleSave() {
    const price = Number(pricePerSlot)
    const minutes = Number(slotMinutes)
    const interval = slotInterval.trim() ? Number(slotInterval) : null
    if (isNaN(price) || price < 0) { toast.error('Valor inválido'); return }
    if (!minutes || minutes <= 0 || !Number.isInteger(minutes)) { toast.error('Duração inválida'); return }
    if (interval !== null && (interval <= 0 || !Number.isInteger(interval))) { toast.error('Intervalo inválido'); return }
    if (enabledShiftKeys.length === 0) { toast.error('Selecione ao menos um turno'); return }
    if (enabledWeekdays.length === 0) { toast.error('Selecione ao menos um dia da semana'); return }

    setSaving(true)
    try {
      // Todos os turnos ativos marcados (ou todos os 7 dias) = equivalente a
      // "sem restrição" — manda vazio, mais robusto a um turno novo ser
      // ativado depois.
      const activeKeys = shifts.filter((s) => s.active).map((s) => s.key)
      const allActiveSelected = activeKeys.length > 0 && activeKeys.every((k) => enabledShiftKeys.includes(k))
      const allWeekdaysSelected = enabledWeekdays.length === ALL_WEEKDAYS.length
      await courtsApi.updateCourt(court.id, {
        pricePerSlot: price,
        slotMinutes: minutes,
        slotInterval: interval,
        enabledShiftKeys: allActiveSelected ? [] : enabledShiftKeys,
        enabledWeekdays: allWeekdaysSelected ? [] : enabledWeekdays,
      })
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
        {/* Price & interval */}
        <div>
          <p className="text-sm font-semibold text-fg mb-3">Preço e intervalo</p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-fg-muted mb-1">Valor por slot (R$)</label>
              <div className="flex items-center gap-1.5">
                <span className="text-sm text-fg-muted">R$</span>
                <input
                  type="number"
                  min={0}
                  step={0.01}
                  value={pricePerSlot}
                  onChange={(e) => setPricePerSlot(e.target.value)}
                  className="w-full min-w-0 rounded-lg border border-border px-3 py-2 text-sm focus:border-primary-500 focus:ring-1 focus:ring-primary-500/30 outline-none bg-surface"
                />
              </div>
              <p className="text-xs text-fg-muted mt-1">{formatCurrency(Number(pricePerSlot) || 0)} / slot</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-fg-muted mb-1">Duração do slot</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={15}
                  step={15}
                  value={slotMinutes}
                  onChange={(e) => setSlotMinutes(e.target.value)}
                  className="w-full min-w-0 rounded-lg border border-border px-3 py-2 text-sm focus:border-primary-500 focus:ring-1 focus:ring-primary-500/30 outline-none bg-surface"
                />
                <span className="text-sm text-fg-muted whitespace-nowrap">min</span>
              </div>
            </div>
          </div>
          <div className="mt-4">
            <label className="block text-xs font-medium text-fg-muted mb-1">Intervalo entre horários mostrados</label>
            <div className="flex items-center gap-1.5 max-w-[calc(50%-0.5rem)]">
              <input
                type="number"
                min={5}
                step={5}
                value={slotInterval}
                onChange={(e) => setSlotInterval(e.target.value)}
                placeholder="Igual à duração"
                className="w-full min-w-0 rounded-lg border border-border px-3 py-2 text-sm focus:border-primary-500 focus:ring-1 focus:ring-primary-500/30 outline-none bg-surface"
              />
              <span className="text-sm text-fg-muted whitespace-nowrap">min</span>
            </div>
            <p className="text-xs text-fg-muted mt-1">
              Ex.: duração 60min + intervalo 30min mostra horários de 30 em 30 (09:00, 09:30...), cada um ocupando 1h.
            </p>
          </div>
        </div>

        {/* Turnos que esta quadra atende */}
        <div>
          <p className="text-sm font-semibold text-fg mb-1 flex items-center gap-1.5">
            <Clock3 size={15} /> Turnos desta quadra
          </p>
          <p className="text-xs text-fg-muted mb-3">
            A quadra só abre nos turnos marcados abaixo — horário, preço e promoção de cada um são configurados em Configurações → Horários.
          </p>
          {shiftsLoading ? (
            <p className="text-xs text-fg-muted">Carregando turnos…</p>
          ) : (
            <div className="flex flex-col gap-2">
              {shifts.map((shift) => (
                <label
                  key={shift.key}
                  className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 cursor-pointer transition-colors ${
                    !shift.active
                      ? 'opacity-50 cursor-not-allowed border-border'
                      : enabledShiftKeys.includes(shift.key)
                        ? 'border-primary-500 bg-primary-soft'
                        : 'border-border'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={enabledShiftKeys.includes(shift.key)}
                    disabled={!shift.active}
                    onChange={() => toggleShift(shift.key)}
                    className="w-4 h-4 rounded accent-orange-500"
                  />
                  <div className="flex-1 min-w-0">
                    <span className="text-sm font-medium text-fg">{shift.name}</span>
                    <span className="text-xs text-fg-muted ml-2">
                      {shift.startTime} – {shift.endTime}{!shift.active ? ' · desativado' : ''}
                    </span>
                  </div>
                </label>
              ))}
            </div>
          )}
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

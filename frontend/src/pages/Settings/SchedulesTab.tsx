import { useState, useEffect, useCallback, useMemo } from 'react'
import toast from 'react-hot-toast'
import { Save, RotateCcw, Clock3 } from 'lucide-react'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import { TimePeriodsSection } from './TimePeriodsSection'
import * as courtsApi from '../../api/courts.api'
import * as settingsApi from '../../api/settings.api'
import type { Court } from '../../types/court'
import { errMsg } from '../../utils/apiError'

function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

// Todos os horários de início possíveis para a quadra: a união do
// funcionamento de todos os dias ativos do estabelecimento, passo a passo
// conforme o intervalo de exibição da quadra (pode ser menor que a duração
// da reserva — ex.: passo 30min, reserva de 60min). Um horário aqui pode não
// existir em todos os dias (ex.: domingo fecha mais cedo) — nesse caso o
// preço individual simplesmente não se aplica naquele dia.
function generateAllPossibleSlots(hours: settingsApi.DayHours[], stepMinutes: number, durationMinutes: number): string[] {
  const active = hours.filter((h) => h.active)
  if (active.length === 0 || stepMinutes <= 0 || durationMinutes <= 0) return []

  const earliestOpen = Math.min(...active.map((h) => timeToMinutes(h.openTime)))
  const latestClose = Math.max(...active.map((h) => timeToMinutes(h.closeTime)))

  const slots: string[] = []
  for (let t = earliestOpen; t + durationMinutes <= latestClose; t += stepMinutes) {
    slots.push(minutesToTime(t))
  }
  return slots
}

export function SchedulesTab() {
  const [courts, setCourts] = useState<Court[]>([])
  const [businessHours, setBusinessHours] = useState<settingsApi.DayHours[]>([])
  const [selectedCourtId, setSelectedCourtId] = useState<string>('')
  const [loading, setLoading] = useState(true)

  const [overrides, setOverrides] = useState<Record<string, courtsApi.CourtSlotPrice>>({})
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [loadingOverrides, setLoadingOverrides] = useState(false)
  const [savingSlot, setSavingSlot] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [courtList, hours] = await Promise.all([
        courtsApi.listCourts({ active: true }),
        settingsApi.getBusinessHours(),
      ])
      setCourts(courtList)
      setBusinessHours(hours)
      setSelectedCourtId((prev) => prev || courtList[0]?.id || '')
    } catch {
      toast.error('Erro ao carregar quadras e horário de funcionamento')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const selectedCourt = courts.find((c) => c.id === selectedCourtId)

  const loadOverrides = useCallback(async (courtId: string) => {
    setLoadingOverrides(true)
    try {
      const list = await courtsApi.listCourtSlotPrices(courtId)
      const byStart: Record<string, courtsApi.CourtSlotPrice> = {}
      for (const item of list) byStart[item.startTime] = item
      setOverrides(byStart)
      setDrafts({})
    } catch {
      toast.error('Erro ao carregar horários individuais')
    } finally {
      setLoadingOverrides(false)
    }
  }, [])

  useEffect(() => {
    if (selectedCourtId) loadOverrides(selectedCourtId)
  }, [selectedCourtId, loadOverrides])

  const slots = useMemo(
    () => (selectedCourt
      ? generateAllPossibleSlots(businessHours, selectedCourt.slotInterval ?? selectedCourt.slotMinutes, selectedCourt.slotMinutes)
      : []),
    [businessHours, selectedCourt],
  )

  function draftFor(startTime: string): string {
    if (drafts[startTime] !== undefined) return drafts[startTime]
    const override = overrides[startTime]
    if (override) return String(override.price)
    return selectedCourt ? String(Number(selectedCourt.pricePerSlot)) : ''
  }

  function isDirty(startTime: string): boolean {
    if (drafts[startTime] === undefined) return false
    const current = overrides[startTime] ? String(overrides[startTime].price) : String(Number(selectedCourt?.pricePerSlot ?? 0))
    return drafts[startTime] !== current
  }

  async function saveSlot(startTime: string) {
    if (!selectedCourtId) return
    const value = draftFor(startTime)
    const price = Number(value)
    if (value.trim() === '' || isNaN(price) || price < 0) {
      toast.error('Preço inválido')
      return
    }
    setSavingSlot(startTime)
    try {
      const saved = await courtsApi.upsertCourtSlotPrice(selectedCourtId, startTime, price)
      setOverrides((prev) => ({ ...prev, [startTime]: saved }))
      setDrafts((prev) => { const next = { ...prev }; delete next[startTime]; return next })
      toast.success(`Horário ${startTime} atualizado`)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao salvar horário')
    } finally {
      setSavingSlot(null)
    }
  }

  async function resetSlot(startTime: string) {
    if (!selectedCourtId) return
    setSavingSlot(startTime)
    try {
      await courtsApi.deleteCourtSlotPrice(selectedCourtId, startTime)
      setOverrides((prev) => { const next = { ...prev }; delete next[startTime]; return next })
      setDrafts((prev) => { const next = { ...prev }; delete next[startTime]; return next })
      toast.success('Horário voltou ao valor padrão da quadra')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao restaurar horário')
    } finally {
      setSavingSlot(null)
    }
  }

  if (loading) {
    return <div className="flex justify-center py-16"><Spinner size="lg" className="text-orange-500" /></div>
  }

  if (courts.length === 0) {
    return <p className="text-sm text-gray-400 dark:text-gray-500 text-center py-10">Nenhuma quadra ativa cadastrada ainda.</p>
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Seletor de quadra */}
      <div className="flex flex-wrap gap-2">
        {courts.map((court) => (
          <button
            key={court.id}
            type="button"
            onClick={() => setSelectedCourtId(court.id)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
              selectedCourtId === court.id
                ? 'bg-orange-500 border-orange-500 text-white'
                : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:border-orange-300'
            }`}
          >
            {court.name}
          </button>
        ))}
      </div>

      {selectedCourt && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          {/* Coluna 1: horários individuais */}
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden">
            <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-100 dark:border-gray-800">
              <div className="w-9 h-9 bg-orange-500 rounded-xl flex items-center justify-center">
                <Clock3 size={18} className="text-white" />
              </div>
              <div>
                <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Horários individuais</p>
                <p className="text-xs text-gray-400 dark:text-gray-500">
                  Preço por horário — {selectedCourt.name} ({selectedCourt.slotMinutes} min)
                </p>
              </div>
            </div>

            <div className="px-6 py-4">
              {loadingOverrides ? (
                <div className="flex justify-center py-8"><Spinner size="lg" className="text-orange-500" /></div>
              ) : slots.length === 0 ? (
                <p className="text-sm text-gray-400 dark:text-gray-500 text-center py-8">
                  Configure o horário de funcionamento do estabelecimento na aba "Estabelecimento" para ver os horários aqui.
                </p>
              ) : (
                <div className="flex flex-col gap-1.5 max-h-[520px] overflow-y-auto pr-1">
                  {slots.map((startTime) => {
                    const hasOverride = !!overrides[startTime]
                    const dirty = isDirty(startTime)
                    const busy = savingSlot === startTime
                    return (
                      <div
                        key={startTime}
                        className={`flex items-center gap-2 p-2 rounded-xl border transition-colors ${
                          hasOverride
                            ? 'border-orange-200 dark:border-orange-800 bg-orange-50/40 dark:bg-orange-900/10'
                            : 'border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800'
                        }`}
                      >
                        <span className="text-sm font-medium text-gray-700 dark:text-gray-200 w-14 shrink-0">{startTime}</span>
                        <div className="flex items-center gap-1 flex-1 min-w-0">
                          <span className="text-xs text-gray-400 dark:text-gray-500">R$</span>
                          <input
                            type="number"
                            min={0}
                            step={0.01}
                            value={draftFor(startTime)}
                            onChange={(e) => setDrafts((prev) => ({ ...prev, [startTime]: e.target.value }))}
                            className="w-full rounded-lg border border-gray-200 dark:border-gray-600 px-2 py-1.5 text-sm text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-800 focus:border-orange-400 focus:ring-1 focus:ring-orange-200 dark:focus:ring-orange-800 outline-none"
                          />
                        </div>
                        {hasOverride && (
                          <span className="text-[10px] font-semibold uppercase text-orange-600 dark:text-orange-400 shrink-0">
                            Personalizado
                          </span>
                        )}
                        {hasOverride && !dirty && (
                          <button
                            type="button"
                            onClick={() => resetSlot(startTime)}
                            disabled={busy}
                            title="Restaurar valor padrão da quadra"
                            className="p-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-gray-400 hover:text-red-500 hover:border-red-300 transition-colors shrink-0"
                          >
                            <RotateCcw size={13} />
                          </button>
                        )}
                        {dirty && (
                          <Button size="sm" onClick={() => saveSlot(startTime)} loading={busy} className="shrink-0">
                            <Save size={13} />
                          </Button>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Coluna 2: faixas de horário */}
          <TimePeriodsSection defaultCourtId={selectedCourtId} filterCourtId={selectedCourtId} />
        </div>
      )}
    </div>
  )
}

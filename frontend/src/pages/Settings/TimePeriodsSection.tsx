import { useState, useEffect, useCallback } from 'react'
import toast from 'react-hot-toast'
import { Clock3, Flame, Plus, Trash2, Pencil, Tag, Loader2, Power } from 'lucide-react'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import * as settingsApi from '../../api/settings.api'
import type { TimePeriod, TimePeriodPayload } from '../../api/settings.api'
import * as courtsApi from '../../api/courts.api'
import type { Court } from '../../types/court'
import { formatCurrency } from '../../utils/format'
import { errMsg, getFieldErrors } from '../../utils/apiError'
import { useFeatureFlag } from '../../hooks/useFeatureFlags'

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

// "00:00" no fim da faixa = meia-noite (fim do dia), não o início.
function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}
function closingToMinutes(time: string): number {
  return time === '00:00' ? 1440 : toMinutes(time)
}

interface Draft {
  courtId: string
  label: string
  weekdays: number[]
  startTime: string
  endTime: string
  premium: boolean
  price: string
  promoPrice: string
  promoLabel: string
  active: boolean
}

const EMPTY_DRAFT: Draft = {
  courtId: '',
  label: '',
  weekdays: [],
  startTime: '18:00',
  endTime: '22:00',
  premium: false,
  price: '',
  promoPrice: '',
  promoLabel: '',
  active: true,
}

function toDraft(period: TimePeriod): Draft {
  return {
    courtId: period.courtId ?? '',
    label: period.label ?? '',
    weekdays: period.weekdays,
    startTime: period.startTime,
    endTime: period.endTime,
    premium: period.premium,
    price: period.price === null ? '' : String(period.price),
    promoPrice: period.promoPrice === null ? '' : String(period.promoPrice),
    promoLabel: period.promoLabel ?? '',
    active: period.active,
  }
}

function toPayload(draft: Draft): TimePeriodPayload {
  const price = draft.price.trim() === '' ? null : Number(draft.price)
  const promoPrice = draft.promoPrice.trim() === '' ? null : Number(draft.promoPrice)
  return {
    courtId: draft.courtId || null,
    label: draft.label.trim() || null,
    weekdays: draft.weekdays,
    startTime: draft.startTime,
    endTime: draft.endTime,
    premium: draft.premium,
    price,
    promoPrice,
    promoLabel: draft.promoLabel.trim() || null,
    active: draft.active,
  }
}

const inputClass =
  'w-full rounded-lg border border-gray-200 dark:border-gray-600 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-800 focus:border-orange-400 focus:ring-1 focus:ring-orange-200 dark:focus:ring-orange-800 outline-none'
const labelClass = 'text-xs font-medium text-gray-600 dark:text-gray-400 block mb-1'

interface TimePeriodsSectionProps {
  /** Quando informado, novas faixas já nascem com essa quadra selecionada. */
  defaultCourtId?: string
  /** Quando informado, só mostra faixas desta quadra + as que valem para "todas as quadras". */
  filterCourtId?: string
}

/**
 * Faixas de horário da arena: o dono escolhe os períodos que quiser
 * (13:00–15:00, 13:00–14:00, ...), marca quais são horário nobre, define o
 * valor de cada faixa e uma promoção opcional. Refletido no módulo de Quadras
 * e no link público de agendamento.
 */
export function TimePeriodsSection({ defaultCourtId, filterCourtId }: TimePeriodsSectionProps = {}) {
  const timePeriodsEnabled = useFeatureFlag('time_periods')
  const [periods, setPeriods] = useState<TimePeriod[]>([])
  const [courts, setCourts] = useState<Court[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState<string | null>(null) // id da faixa ou 'new'
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [deleting, setDeleting] = useState<TimePeriod | null>(null)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  const visiblePeriods = filterCourtId
    ? periods.filter((p) => !p.courtId || p.courtId === filterCourtId)
    : periods

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [list, courtList] = await Promise.all([
        settingsApi.listTimePeriods(),
        courtsApi.listCourts().catch(() => [] as Court[]),
      ])
      setPeriods(list)
      setCourts(courtList)
    } catch {
      toast.error('Erro ao carregar as faixas de horário')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  function startNew() {
    setEditing('new')
    setDraft(defaultCourtId ? { ...EMPTY_DRAFT, courtId: defaultCourtId } : EMPTY_DRAFT)
  }

  function startEdit(period: TimePeriod) {
    setEditing(period.id)
    setDraft(toDraft(period))
  }

  function setField<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }))
  }

  function toggleWeekday(day: number) {
    setDraft((prev) => ({
      ...prev,
      weekdays: prev.weekdays.includes(day)
        ? prev.weekdays.filter((d) => d !== day)
        : [...prev.weekdays, day].sort((a, b) => a - b),
    }))
  }

  async function save() {
    if (toMinutes(draft.startTime) >= closingToMinutes(draft.endTime)) {
      toast.error('Horário final deve ser depois do inicial')
      return
    }
    const payload = toPayload(draft)
    if (payload.promoPrice !== null && payload.price !== null && payload.promoPrice >= payload.price) {
      toast.error('Valor promocional deve ser menor que o valor do horário')
      return
    }
    setSaving(true)
    try {
      if (editing === 'new') {
        await settingsApi.createTimePeriod(payload)
        toast.success('Faixa de horário criada')
      } else if (editing) {
        await settingsApi.updateTimePeriod(editing, payload)
        toast.success('Faixa de horário atualizada')
      }
      setEditing(null)
      await load()
    } catch (err) {
      const fieldErrors = getFieldErrors(err)
      toast.error((fieldErrors && Object.values(fieldErrors)[0]) ?? errMsg(err) ?? 'Erro ao salvar a faixa')
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(period: TimePeriod) {
    setTogglingId(period.id)
    try {
      await settingsApi.setTimePeriodActive(period.id, !period.active)
      toast.success(period.active ? 'Faixa desativada' : 'Faixa ativada')
      await load()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao atualizar a faixa')
    } finally {
      setTogglingId(null)
    }
  }

  async function confirmDelete() {
    if (!deleting) return
    try {
      await settingsApi.deleteTimePeriod(deleting.id)
      toast.success('Faixa removida')
      setDeleting(null)
      if (editing === deleting.id) setEditing(null)
      await load()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao remover a faixa')
    }
  }

  function courtName(courtId: string | null): string {
    if (!courtId) return 'Todas as quadras'
    return courts.find((c) => c.id === courtId)?.name ?? 'Quadra removida'
  }

  const form = (
    <div className="border border-orange-200 dark:border-orange-800 bg-orange-50/40 dark:bg-orange-900/10 rounded-xl p-4 flex flex-col gap-4">
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div>
          <label className={labelClass}>Início</label>
          <input type="time" value={draft.startTime} onChange={(e) => setField('startTime', e.target.value)} className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>Fim</label>
          <input type="time" value={draft.endTime} onChange={(e) => setField('endTime', e.target.value)} className={inputClass} />
        </div>
        <div className="sm:col-span-2">
          <label className={labelClass}>Nome da faixa (opcional)</label>
          <input
            type="text"
            maxLength={60}
            placeholder="Ex: Horário mais desejado"
            value={draft.label}
            onChange={(e) => setField('label', e.target.value)}
            className={inputClass}
          />
        </div>
      </div>

      <div>
        <label className={labelClass}>Dias da semana <span className="text-gray-400">(nenhum selecionado = todos os dias)</span></label>
        <div className="flex flex-wrap gap-1.5">
          {WEEKDAYS.map((name, day) => {
            const on = draft.weekdays.includes(day)
            return (
              <button
                key={day}
                type="button"
                onClick={() => toggleWeekday(day)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  on
                    ? 'bg-orange-500 border-orange-500 text-white'
                    : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:border-orange-300'
                }`}
              >
                {name}
              </button>
            )
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className={labelClass}>Quadra</label>
          <select value={draft.courtId} onChange={(e) => setField('courtId', e.target.value)} className={inputClass}>
            <option value="">Todas as quadras</option>
            {courts.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass}>Valor do horário (R$)</label>
          <input
            type="number"
            min={0}
            step={0.01}
            placeholder="Valor da quadra"
            value={draft.price}
            onChange={(e) => setField('price', e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>Valor promocional (R$)</label>
          <input
            type="number"
            min={0}
            step={0.01}
            placeholder="Sem promoção"
            value={draft.promoPrice}
            onChange={(e) => setField('promoPrice', e.target.value)}
            className={inputClass}
          />
        </div>
      </div>

      {draft.promoPrice.trim() !== '' && (
        <div>
          <label className={labelClass}>Etiqueta da promoção (opcional)</label>
          <input
            type="text"
            maxLength={60}
            placeholder="Ex: Promoção de inverno"
            value={draft.promoLabel}
            onChange={(e) => setField('promoLabel', e.target.value)}
            className={inputClass}
          />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-5">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={draft.premium}
            onChange={(e) => setField('premium', e.target.checked)}
            className="w-4 h-4 rounded accent-amber-500"
          />
          <span className="text-sm font-medium text-gray-700 dark:text-gray-200 flex items-center gap-1">
            <Flame size={14} className="text-amber-500" /> Horário mais desejado
          </span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={draft.active}
            onChange={(e) => setField('active', e.target.checked)}
            className="w-4 h-4 rounded accent-orange-500"
          />
          <span className="text-sm font-medium text-gray-700 dark:text-gray-200">Ativa</span>
        </label>
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="secondary" size="sm" onClick={() => setEditing(null)} disabled={saving}>Cancelar</Button>
        <Button size="sm" onClick={save} loading={saving}>Salvar faixa</Button>
      </div>
    </div>
  )

  return (
    <div className="max-w-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-100 dark:border-gray-800">
        <div className="w-9 h-9 bg-amber-500 rounded-xl flex items-center justify-center">
          <Clock3 size={18} className="text-white" />
        </div>
        <div className="flex-1">
          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Faixas de horário</p>
          <p className="text-xs text-gray-400 dark:text-gray-500">
            Horário mais desejado, valor por período e promoções — aplicados nas Quadras e no link público
          </p>
        </div>
        {editing === null && (
          <button
            onClick={startNew}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-800 hover:bg-orange-50 dark:hover:bg-orange-900/20 rounded-lg px-3 py-1.5 transition-colors"
          >
            <Plus size={13} /> Nova faixa
          </button>
        )}
      </div>

      <div className="px-6 py-5 flex flex-col gap-3">
        {!timePeriodsEnabled && (
          <p className="text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
            Função desligada em Configurações → Geral: as faixas abaixo continuam salvas, mas não afetam preço/disponibilidade até serem reativadas.
          </p>
        )}
        {loading ? (
          <div className="flex justify-center py-10"><Spinner size="lg" className="text-orange-500" /></div>
        ) : (
          <>
            {editing === 'new' && form}

            {visiblePeriods.length === 0 && editing !== 'new' ? (
              <p className="text-sm text-gray-400 dark:text-gray-500 text-center py-8">
                Nenhuma faixa configurada — os horários usam o valor padrão da quadra.
              </p>
            ) : (
              visiblePeriods.map((period) =>
                editing === period.id ? (
                  <div key={period.id}>{form}</div>
                ) : (
                  <div
                    key={period.id}
                    className={`flex items-center gap-3 p-3 rounded-xl border transition-colors flex-wrap ${
                      period.premium
                        ? 'border-amber-300 dark:border-amber-700 bg-amber-50/60 dark:bg-amber-900/10'
                        : 'border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800'
                    } ${period.active ? '' : 'opacity-60'}`}
                  >
                    <div className="flex-1 min-w-0 flex flex-col gap-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                          {period.startTime} – {period.endTime}
                        </span>
                        {period.premium && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-400 bg-amber-100 dark:bg-amber-900/30 border border-amber-300 dark:border-amber-700 px-2 py-0.5 rounded-full">
                            <Flame size={10} /> MAIS DESEJADO
                          </span>
                        )}
                        {period.label && (
                          <span className="text-xs text-gray-500 dark:text-gray-400">{period.label}</span>
                        )}
                        {!period.active && (
                          <span className="text-[11px] text-gray-500 bg-gray-200 dark:bg-gray-700 px-2 py-0.5 rounded-full">Inativa</span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {period.weekdays.length === 0
                          ? 'Todos os dias'
                          : period.weekdays.map((d) => WEEKDAYS[d]).join(', ')}
                        {' · '}
                        {courtName(period.courtId)}
                      </p>
                      <div className="flex items-center gap-2 text-xs">
                        {period.promoPrice !== null ? (
                          <>
                            {period.price !== null && (
                              <span className="text-gray-400 line-through">{formatCurrency(period.price)}</span>
                            )}
                            <span className="font-semibold text-green-600 dark:text-green-400">
                              {formatCurrency(period.promoPrice)}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-green-700 dark:text-green-400 bg-green-50 dark:bg-green-900/20 px-1.5 py-0.5 rounded">
                              <Tag size={10} /> {period.promoLabel ?? 'Promoção'}
                            </span>
                          </>
                        ) : period.price !== null ? (
                          <span className="font-semibold text-gray-700 dark:text-gray-200">{formatCurrency(period.price)}</span>
                        ) : (
                          <span className="text-gray-400">Valor da quadra</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => toggleActive(period)}
                        disabled={togglingId === period.id}
                        className={`p-1.5 rounded-lg border transition-colors disabled:opacity-50 ${
                          period.active
                            ? 'border-green-200 dark:border-green-800 text-green-600 hover:text-red-500 hover:border-red-300'
                            : 'border-gray-200 dark:border-gray-600 text-gray-400 hover:text-green-600 hover:border-green-300'
                        }`}
                        title={period.active ? 'Desativar faixa' : 'Ativar faixa'}
                      >
                        {togglingId === period.id ? <Loader2 size={14} className="animate-spin" /> : <Power size={14} />}
                      </button>
                      <button
                        onClick={() => startEdit(period)}
                        className="p-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-gray-400 hover:text-orange-500 hover:border-orange-300 transition-colors"
                        title="Editar faixa"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        onClick={() => setDeleting(period)}
                        className="p-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-gray-400 hover:text-red-500 hover:border-red-300 transition-colors"
                        title="Remover faixa"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ),
              )
            )}

            {editing === null && visiblePeriods.length > 0 && (
              <button
                onClick={startNew}
                className="self-start inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 dark:text-gray-400 hover:text-orange-600 border border-dashed border-gray-300 dark:border-gray-600 hover:border-orange-300 rounded-lg px-3 py-2 transition-colors"
              >
                <Plus size={13} /> Adicionar outra faixa
              </button>
            )}

            {saving && editing === null && (
              <span className="text-xs text-gray-400 flex items-center gap-1"><Loader2 size={12} className="animate-spin" /> salvando…</span>
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        open={!!deleting}
        title="Remover faixa de horário"
        message={
          deleting
            ? `A faixa ${deleting.startTime} – ${deleting.endTime} deixará de valer. Os horários voltam ao valor padrão da quadra.`
            : ''
        }
        confirmLabel="Remover"
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </div>
  )
}

import { useState, useEffect, useCallback } from 'react'
import toast from 'react-hot-toast'
import { Sun, Sunset, Moon, Flame } from 'lucide-react'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import * as settingsApi from '../../api/settings.api'
import type { Shift } from '../../api/settings.api'
import { SHIFT_KEYS, SHIFT_LABELS, SHIFT_PROMO_SLOT_COUNT } from '../../utils/shifts'
import { errMsg, getFieldErrors } from '../../utils/apiError'

const SHIFT_ICONS = { MANHA: Sun, TARDE: Sunset, NOITE: Moon }

interface Draft {
  startTime: string
  endTime: string
  active: boolean
  premium: boolean
  price: string
  promoPrice: string
  promoLabel: string
  bufferMinutes: string
}

function toDraft(shift: Shift): Draft {
  return {
    startTime: shift.startTime,
    endTime: shift.endTime,
    active: shift.active,
    premium: shift.premium,
    price: shift.price === null ? '' : String(shift.price),
    promoPrice: shift.promoPrice === null ? '' : String(shift.promoPrice),
    promoLabel: shift.promoLabel ?? '',
    bufferMinutes: String(shift.bufferMinutes),
  }
}

const inputClass =
  'w-full rounded-lg border border-gray-200 dark:border-gray-600 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-800 focus:border-orange-400 focus:ring-1 focus:ring-orange-200 dark:focus:ring-orange-800 outline-none'
const labelClass = 'text-xs font-medium text-gray-600 dark:text-gray-400 block mb-1'

/**
 * Turnos do dia (Manhã/Tarde/Noite) — única configuração de horário da
 * arena: define quando o estabelecimento funciona (a união dos turnos
 * ativos) e o preço/promoção/intervalo de cada um. A promoção só prevalece
 * quando o cliente seleciona EXATAMENTE 2 horários dentro do turno (ver
 * SHIFT_PROMO_SLOT_COUNT); com 1 horário, ou com 3+, vale o preço normal.
 */
export function ShiftsSection() {
  const [shifts, setShifts] = useState<Shift[]>([])
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await settingsApi.getShifts()
      setShifts(data)
      setDrafts(Object.fromEntries(data.map((s) => [s.key, toDraft(s)])))
    } catch {
      toast.error('Erro ao carregar os turnos')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  function setField<K extends keyof Draft>(key: string, field: K, value: Draft[K]) {
    setDrafts((prev) => ({ ...prev, [key]: { ...prev[key], [field]: value } }))
  }

  const isDirty = shifts.some((s) => {
    const d = drafts[s.key]
    if (!d) return false
    return (
      d.startTime !== s.startTime || d.endTime !== s.endTime || d.active !== s.active || d.premium !== s.premium ||
      (d.price.trim() ? Number(d.price) : null) !== s.price ||
      (d.promoPrice.trim() ? Number(d.promoPrice) : null) !== s.promoPrice ||
      (d.promoLabel.trim() || null) !== s.promoLabel ||
      Number(d.bufferMinutes || 0) !== s.bufferMinutes
    )
  })

  async function save() {
    for (const key of SHIFT_KEYS) {
      const d = drafts[key]
      if (!d) continue
      if (d.startTime >= d.endTime && d.endTime !== '00:00') {
        toast.error(`Turno ${SHIFT_LABELS[key]}: horário final deve ser depois do inicial`)
        return
      }
      const price = d.price.trim() ? Number(d.price) : null
      const promoPrice = d.promoPrice.trim() ? Number(d.promoPrice) : null
      // A promoção vale pro combo de SHIFT_PROMO_SLOT_COUNT horários do
      // turno — comparar com o preço de 1 horário só rejeitava até combos
      // com desconto de verdade (ex.: 2x90=180, promo de 150 é válida).
      if (promoPrice !== null && price !== null && promoPrice >= price * SHIFT_PROMO_SLOT_COUNT) {
        toast.error(`Turno ${SHIFT_LABELS[key]}: valor promocional deve ser menor que o valor do turno x ${SHIFT_PROMO_SLOT_COUNT}`)
        return
      }
    }
    setSaving(true)
    try {
      const payload = SHIFT_KEYS.map((key) => {
        const d = drafts[key]
        return {
          key,
          startTime: d.startTime,
          endTime: d.endTime,
          active: d.active,
          premium: d.premium,
          price: d.price.trim() ? Number(d.price) : null,
          promoPrice: d.promoPrice.trim() ? Number(d.promoPrice) : null,
          promoLabel: d.promoLabel.trim() || null,
          bufferMinutes: Math.max(0, Number(d.bufferMinutes) || 0),
        }
      })
      const saved = await settingsApi.saveShifts(payload)
      setShifts(saved)
      setDrafts(Object.fromEntries(saved.map((s) => [s.key, toDraft(s)])))
      toast.success('Turnos salvos')
    } catch (err) {
      const fieldErrors = getFieldErrors(err)
      toast.error((fieldErrors && Object.values(fieldErrors)[0]) ?? errMsg(err) ?? 'Erro ao salvar os turnos')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <div className="flex justify-center py-10"><Spinner size="lg" className="text-orange-500" /></div>
  }

  return (
    <div className="max-w-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-100 dark:border-gray-800">
        <div className="w-9 h-9 bg-orange-500 rounded-xl flex items-center justify-center">
          <Sun size={18} className="text-white" />
        </div>
        <div>
          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Turnos (Manhã / Tarde / Noite)</p>
          <p className="text-xs text-gray-400 dark:text-gray-500">
            Define quando a arena funciona e o preço de cada turno. A promoção só vale ao reservar exatamente {SHIFT_PROMO_SLOT_COUNT} horários dentro dele.
          </p>
        </div>
      </div>

      <div className="px-6 py-5 flex flex-col gap-4">
        {SHIFT_KEYS.map((key) => {
          const d = drafts[key]
          if (!d) return null
          const Icon = SHIFT_ICONS[key]
          return (
            <div
              key={key}
              className={`rounded-xl border p-4 flex flex-col gap-3 transition-colors ${
                d.active ? 'border-gray-200 dark:border-gray-700' : 'border-gray-100 dark:border-gray-800 opacity-60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Icon size={16} className="text-orange-500" />
                  <span className="text-sm font-semibold text-gray-800 dark:text-gray-100">{SHIFT_LABELS[key]}</span>
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={d.active}
                    onChange={(e) => setField(key, 'active', e.target.checked)}
                    className="w-4 h-4 rounded accent-orange-500"
                  />
                  <span className="text-xs text-gray-500 dark:text-gray-400">Ativo</span>
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className={labelClass}>Início</label>
                  <input type="time" value={d.startTime} onChange={(e) => setField(key, 'startTime', e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className={labelClass}>Fim</label>
                  <input type="time" value={d.endTime} onChange={(e) => setField(key, 'endTime', e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className={labelClass}>Valor (R$)</label>
                  <input
                    type="number" min={0} step={0.01} placeholder="Valor da quadra"
                    value={d.price} onChange={(e) => setField(key, 'price', e.target.value)} className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Promocional (R$)</label>
                  <input
                    type="number" min={0} step={0.01} placeholder={`Ao reservar ${SHIFT_PROMO_SLOT_COUNT}`}
                    value={d.promoPrice} onChange={(e) => setField(key, 'promoPrice', e.target.value)} className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} title="Intervalo entre reservas nesse turno (ex.: tempo de limpeza)">Intervalo (min)</label>
                  <input
                    type="number" min={0} max={120} step={5}
                    value={d.bufferMinutes} onChange={(e) => setField(key, 'bufferMinutes', e.target.value)} className={inputClass}
                  />
                </div>
              </div>

              {d.promoPrice.trim() !== '' && (
                <input
                  type="text" maxLength={60} placeholder="Etiqueta da promoção (ex: Combo 2h da noite)"
                  value={d.promoLabel} onChange={(e) => setField(key, 'promoLabel', e.target.value)} className={inputClass}
                />
              )}

              <label className="flex items-center gap-2 cursor-pointer self-start">
                <input
                  type="checkbox"
                  checked={d.premium}
                  onChange={(e) => setField(key, 'premium', e.target.checked)}
                  className="w-4 h-4 rounded accent-amber-500"
                />
                <span className="text-sm font-medium text-gray-700 dark:text-gray-200 flex items-center gap-1">
                  <Flame size={14} className="text-amber-500" /> Horário mais desejado
                </span>
              </label>
            </div>
          )
        })}

        <div className="flex justify-end">
          <Button onClick={save} loading={saving} disabled={!isDirty || saving}>
            Salvar turnos
          </Button>
        </div>
      </div>
    </div>
  )
}

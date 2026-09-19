import { useState, useEffect, useCallback } from 'react'
import toast from 'react-hot-toast'
import { Sun, Flame, Plus, Trash2 } from 'lucide-react'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import * as settingsApi from '../../api/settings.api'
import type { Shift, ShiftInput } from '../../api/settings.api'
import { SHIFT_PROMO_SLOT_COUNT } from '../../utils/shifts'
import { errMsg, getFieldErrors } from '../../utils/apiError'

interface Draft {
  name: string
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
    name: shift.name,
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

function emptyDraft(): Draft {
  return { name: '', startTime: '08:00', endTime: '12:00', active: true, premium: false, price: '', promoPrice: '', promoLabel: '', bufferMinutes: '0' }
}

function draftToInput(d: Draft): ShiftInput {
  return {
    name: d.name.trim(),
    startTime: d.startTime,
    endTime: d.endTime,
    active: d.active,
    premium: d.premium,
    price: d.price.trim() ? Number(d.price) : null,
    promoPrice: d.promoPrice.trim() ? Number(d.promoPrice) : null,
    promoLabel: d.promoLabel.trim() || null,
    bufferMinutes: Math.max(0, Number(d.bufferMinutes) || 0),
  }
}

function validateDraft(d: Draft, label: string): string | null {
  if (!d.name.trim()) return 'Dê um nome ao turno'
  if (d.startTime >= d.endTime && d.endTime !== '00:00') return `${label}: horário final deve ser depois do inicial`
  const price = d.price.trim() ? Number(d.price) : null
  const promoPrice = d.promoPrice.trim() ? Number(d.promoPrice) : null
  // A promoção vale pro combo de SHIFT_PROMO_SLOT_COUNT horários do turno —
  // comparar com o preço de 1 horário só rejeitava até combos com desconto de verdade.
  if (promoPrice !== null && price !== null && promoPrice >= price * SHIFT_PROMO_SLOT_COUNT) {
    return `${label}: valor promocional deve ser menor que o valor do turno x ${SHIFT_PROMO_SLOT_COUNT}`
  }
  return null
}

const inputClass =
  'w-full rounded-lg border border-gray-200 dark:border-gray-600 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-800 focus:border-orange-400 focus:ring-1 focus:ring-orange-200 dark:focus:ring-orange-800 outline-none'
const labelClass = 'text-xs font-medium text-gray-600 dark:text-gray-400 block mb-1'

/**
 * Turnos do dia — configuração de horário da arena: cada turno define uma
 * faixa de horário, com preço/promoção/intervalo próprios. A união dos
 * turnos ativos é quando o estabelecimento fica aberto. A promoção só
 * prevalece quando o cliente seleciona EXATAMENTE 2 horários dentro do
 * turno (ver SHIFT_PROMO_SLOT_COUNT); com 1 horário, ou com 3+, vale o
 * preço normal. Turnos podem ser criados, editados e excluídos livremente.
 */
export function ShiftsSection() {
  const [shifts, setShifts] = useState<Shift[]>([])
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [loading, setLoading] = useState(true)
  const [savingKey, setSavingKey] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Shift | null>(null)
  const [deleting, setDeleting] = useState(false)

  const [creating, setCreating] = useState(false)
  const [newDraft, setNewDraft] = useState<Draft>(emptyDraft())
  const [savingNew, setSavingNew] = useState(false)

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

  function isDirty(shift: Shift): boolean {
    const d = drafts[shift.key]
    if (!d) return false
    return (
      d.name.trim() !== shift.name ||
      d.startTime !== shift.startTime || d.endTime !== shift.endTime || d.active !== shift.active || d.premium !== shift.premium ||
      (d.price.trim() ? Number(d.price) : null) !== shift.price ||
      (d.promoPrice.trim() ? Number(d.promoPrice) : null) !== shift.promoPrice ||
      (d.promoLabel.trim() || null) !== shift.promoLabel ||
      Number(d.bufferMinutes || 0) !== shift.bufferMinutes
    )
  }

  async function saveShift(shift: Shift) {
    const d = drafts[shift.key]
    if (!d) return
    const error = validateDraft(d, d.name.trim() || shift.name)
    if (error) { toast.error(error); return }

    setSavingKey(shift.key)
    try {
      const saved = await settingsApi.updateShift(shift.key, draftToInput(d))
      setShifts((prev) => prev.map((s) => (s.key === shift.key ? saved : s)))
      setDrafts((prev) => ({ ...prev, [saved.key]: toDraft(saved) }))
      toast.success('Turno salvo')
    } catch (err) {
      const fieldErrors = getFieldErrors(err)
      toast.error((fieldErrors && Object.values(fieldErrors)[0]) ?? errMsg(err) ?? 'Erro ao salvar o turno')
    } finally {
      setSavingKey(null)
    }
  }

  async function createShift() {
    const error = validateDraft(newDraft, newDraft.name.trim() || 'Novo turno')
    if (error) { toast.error(error); return }

    setSavingNew(true)
    try {
      const saved = await settingsApi.createShift(draftToInput(newDraft))
      setShifts((prev) => [...prev, saved])
      setDrafts((prev) => ({ ...prev, [saved.key]: toDraft(saved) }))
      setNewDraft(emptyDraft())
      setCreating(false)
      toast.success('Turno criado')
    } catch (err) {
      const fieldErrors = getFieldErrors(err)
      toast.error((fieldErrors && Object.values(fieldErrors)[0]) ?? errMsg(err) ?? 'Erro ao criar o turno')
    } finally {
      setSavingNew(false)
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await settingsApi.deleteShift(deleteTarget.key)
      setShifts((prev) => prev.filter((s) => s.key !== deleteTarget.key))
      setDrafts((prev) => {
        const next = { ...prev }
        delete next[deleteTarget.key]
        return next
      })
      toast.success('Turno excluído')
      setDeleteTarget(null)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao excluir o turno')
    } finally {
      setDeleting(false)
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
          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Turnos</p>
          <p className="text-xs text-gray-400 dark:text-gray-500">
            Define quando a arena funciona e o preço de cada turno. A promoção só vale ao reservar exatamente {SHIFT_PROMO_SLOT_COUNT} horários dentro dele. Crie, edite ou exclua turnos livremente.
          </p>
        </div>
      </div>

      <div className="px-6 py-5 flex flex-col gap-4">
        {shifts.map((shift) => {
          const d = drafts[shift.key]
          if (!d) return null
          const dirty = isDirty(shift)
          return (
            <div
              key={shift.key}
              className={`rounded-xl border p-4 flex flex-col gap-3 transition-colors ${
                d.active ? 'border-gray-200 dark:border-gray-700' : 'border-gray-100 dark:border-gray-800 opacity-60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  maxLength={40}
                  value={d.name}
                  onChange={(e) => setField(shift.key, 'name', e.target.value)}
                  placeholder="Nome do turno"
                  className="text-sm font-semibold text-gray-800 dark:text-gray-100 bg-transparent border-b border-transparent hover:border-gray-300 dark:hover:border-gray-600 focus:border-orange-400 outline-none px-0.5 py-0.5 flex-1 min-w-0"
                />
                <div className="flex items-center gap-3 shrink-0">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={d.active}
                      onChange={(e) => setField(shift.key, 'active', e.target.checked)}
                      className="w-4 h-4 rounded accent-orange-500"
                    />
                    <span className="text-xs text-gray-500 dark:text-gray-400">Ativo</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(shift)}
                    className="text-gray-400 hover:text-red-500 dark:text-gray-500 dark:hover:text-red-400 transition-colors"
                    title="Excluir turno"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className={labelClass}>Início</label>
                  <input type="time" value={d.startTime} onChange={(e) => setField(shift.key, 'startTime', e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className={labelClass}>Fim</label>
                  <input type="time" value={d.endTime} onChange={(e) => setField(shift.key, 'endTime', e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className={labelClass}>Valor (R$)</label>
                  <input
                    type="number" min={0} step={0.01} placeholder="Valor da quadra"
                    value={d.price} onChange={(e) => setField(shift.key, 'price', e.target.value)} className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Promocional (R$)</label>
                  <input
                    type="number" min={0} step={0.01} placeholder={`Ao reservar ${SHIFT_PROMO_SLOT_COUNT}`}
                    value={d.promoPrice} onChange={(e) => setField(shift.key, 'promoPrice', e.target.value)} className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} title="Intervalo entre reservas nesse turno (ex.: tempo de limpeza)">Intervalo (min)</label>
                  <input
                    type="number" min={0} max={120} step={5}
                    value={d.bufferMinutes} onChange={(e) => setField(shift.key, 'bufferMinutes', e.target.value)} className={inputClass}
                  />
                </div>
              </div>

              {d.promoPrice.trim() !== '' && (
                <input
                  type="text" maxLength={60} placeholder="Etiqueta da promoção (ex: Combo 2h da noite)"
                  value={d.promoLabel} onChange={(e) => setField(shift.key, 'promoLabel', e.target.value)} className={inputClass}
                />
              )}

              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={d.premium}
                    onChange={(e) => setField(shift.key, 'premium', e.target.checked)}
                    className="w-4 h-4 rounded accent-amber-500"
                  />
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-200 flex items-center gap-1">
                    <Flame size={14} className="text-amber-500" /> Horário mais desejado
                  </span>
                </label>
                <Button size="sm" onClick={() => saveShift(shift)} loading={savingKey === shift.key} disabled={!dirty || savingKey === shift.key}>
                  Salvar
                </Button>
              </div>
            </div>
          )
        })}

        {creating ? (
          <div className="rounded-xl border-2 border-dashed border-orange-300 dark:border-orange-700 p-4 flex flex-col gap-3">
            <input
              type="text"
              maxLength={40}
              autoFocus
              value={newDraft.name}
              onChange={(e) => setNewDraft((d) => ({ ...d, name: e.target.value }))}
              placeholder="Nome do novo turno (ex: Happy hour, Extra de sexta)"
              className={inputClass}
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Início</label>
                <input type="time" value={newDraft.startTime} onChange={(e) => setNewDraft((d) => ({ ...d, startTime: e.target.value }))} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Fim</label>
                <input type="time" value={newDraft.endTime} onChange={(e) => setNewDraft((d) => ({ ...d, endTime: e.target.value }))} className={inputClass} />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => { setCreating(false); setNewDraft(emptyDraft()) }} disabled={savingNew}>
                Cancelar
              </Button>
              <Button size="sm" onClick={createShift} loading={savingNew}>
                Criar turno
              </Button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-200 dark:border-gray-700 py-3 text-sm font-medium text-gray-500 dark:text-gray-400 hover:border-orange-300 hover:text-orange-600 dark:hover:border-orange-700 dark:hover:text-orange-400 transition-colors"
          >
            <Plus size={16} /> Novo turno
          </button>
        )}
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Excluir turno"
        message={`Tem certeza que quer excluir o turno "${deleteTarget?.name}"? Horários dentro dele deixam de existir na agenda.`}
        confirmLabel="Excluir"
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  )
}

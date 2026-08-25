import { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Textarea } from '../../components/ui/Textarea'
import { Spinner } from '../../components/ui/Spinner'
import * as marketingApi from '../../api/marketing.api'
import * as barApi from '../../api/bar.api'
import * as courtsApi from '../../api/courts.api'
import type { BarProduct } from '../../types/bar'
import type { Court } from '../../types/court'
import {
  PROMOTION_SCOPE_LABELS,
  PROMOTION_TYPE_LABELS,
  WEEKDAY_LABELS,
  parseWeekdays,
  type Promotion,
  type PromotionInput,
  type PromotionScope,
  type PromotionType,
} from '../../types/marketing'
import { errMsg } from '../../utils/apiError'
import { toInputDate } from '../../utils/date'

interface PromotionFormProps {
  open: boolean
  promotion?: Promotion
  onClose: () => void
  onSuccess: () => void
}

interface SelectedItem {
  id: string           // barProductId ou courtId
  role: 'BUY' | 'GET'
  quantity: number
}

const TYPE_HINTS: Record<PromotionType, string> = {
  DISCOUNT: 'Percentual de desconto nos itens, quadras ou horários escolhidos.',
  BUNDLE: 'Vários itens vendidos juntos por um preço fechado.',
  BUY_X_GET_Y: 'O cliente paga X unidades e leva Y (ex.: compre 1 leve 2).',
}

export function PromotionForm({ open, promotion, onClose, onSuccess }: PromotionFormProps) {
  const isEdit = !!promotion

  const [name, setName] = useState('')
  const [type, setType] = useState<PromotionType>('DISCOUNT')
  const [scope, setScope] = useState<PromotionScope>('BAR_PRODUCTS')
  const [description, setDescription] = useState('')
  const [discountPercent, setDiscountPercent] = useState<string>('10')
  const [bundlePrice, setBundlePrice] = useState<string>('')
  const [buyQuantity, setBuyQuantity] = useState<string>('1')
  const [getQuantity, setGetQuantity] = useState<string>('2')
  const [recurring, setRecurring] = useState(true)
  const [weekdays, setWeekdays] = useState<number[]>([5])
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [useTimeWindow, setUseTimeWindow] = useState(false)
  const [startTime, setStartTime] = useState('18:00')
  const [endTime, setEndTime] = useState('22:00')
  const [active, setActive] = useState(true)
  const [items, setItems] = useState<SelectedItem[]>([])

  const [products, setProducts] = useState<BarProduct[]>([])
  const [courts, setCourts] = useState<Court[]>([])
  const [loadingCatalog, setLoadingCatalog] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true)
    try {
      const [p, c] = await Promise.all([
        barApi.listProducts(true).catch(() => [] as BarProduct[]),
        courtsApi.listCourts({ active: true }).catch(() => [] as Court[]),
      ])
      setProducts(p)
      setCourts(c)
    } finally {
      setLoadingCatalog(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    loadCatalog()

    if (promotion) {
      setName(promotion.name)
      setType(promotion.type)
      setScope(promotion.scope)
      setDescription(promotion.description ?? '')
      setDiscountPercent(promotion.discountPercent != null ? String(Number(promotion.discountPercent)) : '')
      setBundlePrice(promotion.bundlePrice != null ? String(Number(promotion.bundlePrice)) : '')
      setBuyQuantity(promotion.buyQuantity != null ? String(promotion.buyQuantity) : '1')
      setGetQuantity(promotion.getQuantity != null ? String(promotion.getQuantity) : '2')
      setRecurring(promotion.recurring)
      setWeekdays(parseWeekdays(promotion.weekdays))
      setStartDate(promotion.startDate ? toInputDate(promotion.startDate) : '')
      setEndDate(promotion.endDate ? toInputDate(promotion.endDate) : '')
      setUseTimeWindow(!!promotion.startTime || !!promotion.endTime)
      setStartTime(promotion.startTime ?? '18:00')
      setEndTime(promotion.endTime ?? '22:00')
      setActive(promotion.active)
      setItems(
        promotion.items.map((i) => ({
          id: (i.barProductId ?? i.courtId) as string,
          role: i.role,
          quantity: i.quantity,
        })).filter((i) => !!i.id),
      )
    } else {
      setName('')
      setType('DISCOUNT')
      setScope('BAR_PRODUCTS')
      setDescription('')
      setDiscountPercent('10')
      setBundlePrice('')
      setBuyQuantity('1')
      setGetQuantity('2')
      setRecurring(true)
      setWeekdays([5])
      setStartDate('')
      setEndDate('')
      setUseTimeWindow(false)
      setStartTime('18:00')
      setEndTime('22:00')
      setActive(true)
      setItems([])
    }
    setError(null)
  }, [open, promotion, loadCatalog])

  // Trocar o alvo invalida os itens já escolhidos (produto x quadra).
  function changeScope(next: PromotionScope) {
    setScope(next)
    setItems([])
  }

  const catalog = useMemo(() => {
    if (scope === 'BAR_PRODUCTS') {
      return products.map((p) => ({ id: p.id, label: p.name, hint: `R$ ${Number(p.price).toFixed(2)}` }))
    }
    return courts.map((c) => ({ id: c.id, label: c.name, hint: c.type }))
  }, [scope, products, courts])

  function toggleItem(id: string) {
    setItems((prev) =>
      prev.some((i) => i.id === id)
        ? prev.filter((i) => i.id !== id)
        : [...prev, { id, role: 'BUY', quantity: 1 }],
    )
  }

  function updateItem(id: string, patch: Partial<SelectedItem>) {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)))
  }

  function toggleWeekday(day: number) {
    setWeekdays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()))
  }

  // Espelha as regras do backend para avisar antes de enviar.
  function validate(): string | null {
    if (!name.trim()) return 'Informe o nome da promoção'
    if (type === 'DISCOUNT' && !(Number(discountPercent) > 0)) return 'Informe o percentual de desconto'
    if (type === 'BUNDLE' && !(Number(bundlePrice) > 0)) return 'Informe o preço do combo'
    if (type === 'BUNDLE' && items.length < 2) return 'Venda casada precisa de ao menos 2 itens'
    if (type === 'BUY_X_GET_Y') {
      if (!(Number(buyQuantity) > 0) || !(Number(getQuantity) > 0)) return 'Informe quantas unidades compra e leva'
      if (Number(getQuantity) <= Number(buyQuantity)) return 'A quantidade levada deve ser maior que a comprada'
    }
    if (recurring && weekdays.length === 0) return 'Marque ao menos um dia da semana'
    if (!recurring && (!startDate || !endDate)) return 'Informe a data de início e de fim'
    if (!recurring && startDate && endDate && startDate > endDate) return 'Data final deve ser posterior à inicial'
    if (useTimeWindow && startTime >= endTime) return 'Horário final deve ser posterior ao inicial'
    if (scope !== 'TIME_SLOTS' && items.length === 0) return 'Selecione ao menos um item ou quadra'
    return null
  }

  async function handleSave() {
    const problem = validate()
    if (problem) { setError(problem); return }
    setError(null)

    const payload: PromotionInput = {
      name: name.trim(),
      type,
      scope,
      description: description.trim() || null,
      discountPercent: type === 'DISCOUNT' ? Number(discountPercent) : null,
      bundlePrice: type === 'BUNDLE' ? Number(bundlePrice) : null,
      buyQuantity: type === 'BUY_X_GET_Y' ? Number(buyQuantity) : null,
      getQuantity: type === 'BUY_X_GET_Y' ? Number(getQuantity) : null,
      recurring,
      weekdays: recurring ? weekdays : [],
      startDate: recurring ? null : startDate,
      endDate: recurring ? null : endDate,
      startTime: useTimeWindow ? startTime : null,
      endTime: useTimeWindow ? endTime : null,
      active,
      items: items.map((i) => ({
        ...(scope === 'BAR_PRODUCTS' ? { barProductId: i.id } : { courtId: i.id }),
        role: i.role,
        quantity: i.quantity,
      })),
    }

    setSaving(true)
    try {
      if (isEdit) {
        await marketingApi.updatePromotion(promotion.id, payload)
        toast.success('Promoção atualizada')
      } else {
        await marketingApi.createPromotion(payload)
        toast.success('Promoção criada')
      }
      onSuccess()
      onClose()
    } catch (err) {
      const msg = errMsg(err) ?? 'Erro ao salvar promoção'
      setError(msg)
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  const selectLabel = scope === 'BAR_PRODUCTS' ? 'Itens do bar em promoção' : 'Quadras da promoção'

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? `Editar promoção — ${promotion?.name}` : 'Nova promoção'}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button onClick={handleSave} loading={saving}>Salvar</Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Input label="Nome" value={name} onChange={(e) => setName(e.target.value)} placeholder="Sexta da cerveja" />

        {/* Tipo */}
        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Tipo da promoção</label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(Object.keys(PROMOTION_TYPE_LABELS) as PromotionType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                  type === t
                    ? 'border-orange-500 bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-300'
                    : 'border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:border-orange-300'
                }`}
              >
                {PROMOTION_TYPE_LABELS[t]}
              </button>
            ))}
          </div>
          <p className="text-xs text-gray-400 dark:text-gray-500">{TYPE_HINTS[type]}</p>
        </div>

        {/* Valores por tipo */}
        {type === 'DISCOUNT' && (
          <Input
            label="Desconto (%)"
            type="number"
            min={1}
            max={100}
            value={discountPercent}
            onChange={(e) => setDiscountPercent(e.target.value)}
          />
        )}
        {type === 'BUNDLE' && (
          <Input
            label="Preço do combo (R$)"
            type="number"
            min={0}
            step={0.01}
            value={bundlePrice}
            onChange={(e) => setBundlePrice(e.target.value)}
          />
        )}
        {type === 'BUY_X_GET_Y' && (
          <div className="grid grid-cols-2 gap-4">
            <Input label="Compre (unidades)" type="number" min={1} value={buyQuantity} onChange={(e) => setBuyQuantity(e.target.value)} />
            <Input label="Leve (unidades)" type="number" min={2} value={getQuantity} onChange={(e) => setGetQuantity(e.target.value)} />
          </div>
        )}

        {/* Alvo */}
        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">A promoção vale em</label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(Object.keys(PROMOTION_SCOPE_LABELS) as PromotionScope[]).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => changeScope(s)}
                className={`rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                  scope === s
                    ? 'border-orange-500 bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-300'
                    : 'border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:border-orange-300'
                }`}
              >
                {PROMOTION_SCOPE_LABELS[s]}
              </button>
            ))}
          </div>
          {scope === 'TIME_SLOTS' && (
            <p className="text-xs text-gray-400 dark:text-gray-500">
              Sem quadra selecionada, o desconto vale para todas as quadras dentro da faixa de horário.
            </p>
          )}
        </div>

        {/* Itens / quadras */}
        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
            {selectLabel}
            {scope === 'TIME_SLOTS' && <span className="font-normal text-gray-400"> (opcional)</span>}
          </label>

          {loadingCatalog ? (
            <div className="flex justify-center py-4"><Spinner size="sm" className="text-orange-500" /></div>
          ) : catalog.length === 0 ? (
            <p className="text-xs text-gray-400 dark:text-gray-500 py-2">
              {scope === 'BAR_PRODUCTS' ? 'Nenhum produto ativo no bar.' : 'Nenhuma quadra ativa.'}
            </p>
          ) : (
            <div className="max-h-56 overflow-y-auto rounded-lg border border-gray-200 dark:border-gray-700 divide-y divide-gray-100 dark:divide-gray-800">
              {catalog.map((entry) => {
                const selected = items.find((i) => i.id === entry.id)
                return (
                  <div key={entry.id} className="flex items-center gap-3 px-3 py-2">
                    <input
                      type="checkbox"
                      checked={!!selected}
                      onChange={() => toggleItem(entry.id)}
                      className="accent-orange-500"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-800 dark:text-gray-200 truncate">{entry.label}</p>
                      {entry.hint && <p className="text-[11px] text-gray-400">{entry.hint}</p>}
                    </div>

                    {selected && type === 'BUNDLE' && (
                      <label className="flex items-center gap-1 text-[11px] text-gray-500">
                        Qtd
                        <input
                          type="number"
                          min={1}
                          value={selected.quantity}
                          onChange={(e) => updateItem(entry.id, { quantity: Math.max(1, Number(e.target.value)) })}
                          className="w-14 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-1.5 py-1 text-xs dark:text-gray-100"
                        />
                      </label>
                    )}

                    {selected && type === 'BUY_X_GET_Y' && (
                      <select
                        value={selected.role}
                        onChange={(e) => updateItem(entry.id, { role: e.target.value as 'BUY' | 'GET' })}
                        className="rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-1.5 py-1 text-xs dark:text-gray-100"
                      >
                        <option value="BUY">Compra</option>
                        <option value="GET">Leva grátis</option>
                      </select>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Vigência */}
        <div className="flex flex-col gap-3 rounded-xl border border-gray-200 dark:border-gray-700 p-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setRecurring(true)}
              className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                recurring
                  ? 'border-orange-500 bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-300'
                  : 'border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300'
              }`}
            >
              Dia fixo da semana
            </button>
            <button
              type="button"
              onClick={() => setRecurring(false)}
              className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                !recurring
                  ? 'border-orange-500 bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-300'
                  : 'border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300'
              }`}
            >
              Período (início e fim)
            </button>
          </div>

          {recurring ? (
            <div className="flex flex-col gap-1.5">
              <p className="text-xs text-gray-500 dark:text-gray-400">Vale toda semana nos dias marcados.</p>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_LABELS.map((label, day) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => toggleWeekday(day)}
                    className={`w-12 rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors ${
                      weekdays.includes(day)
                        ? 'border-orange-500 bg-orange-500 text-white'
                        : 'border-gray-300 dark:border-gray-600 text-gray-500 dark:text-gray-400 hover:border-orange-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              <Input label="Início" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              <Input label="Fim" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          )}

          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
            <input type="checkbox" checked={useTimeWindow} onChange={(e) => setUseTimeWindow(e.target.checked)} className="accent-orange-500" />
            Só vale em uma faixa de horário
          </label>
          {useTimeWindow && (
            <div className="grid grid-cols-2 gap-4">
              <Input label="Das" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
              <Input label="Até" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </div>
          )}
        </div>

        <Textarea
          label="Descrição (opcional)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Texto exibido para o cliente no link público"
        />

        <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="accent-orange-500" />
          Promoção ativa
        </label>

        {error && <p className="text-sm text-red-500">{error}</p>}
      </div>
    </Modal>
  )
}

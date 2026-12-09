import { useState, useEffect } from 'react'
import { useForm, useFieldArray } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Plus, Trash2 } from 'lucide-react'
import { formatPhone } from '../../utils/format'
import toast from 'react-hot-toast'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Textarea } from '../../components/ui/Textarea'
import { ClientSearchInput } from '../../components/ClientSearchInput'
import type { Rental } from '../../types/rental'
import type { Court } from '../../types/court'
import * as rentalsApi from '../../api/rentals.api'
import { errMsg } from '../../utils/apiError'
import { WEEKDAY_LABELS } from '../../constants/shared'
import { slotsForWeekday } from '../../utils/rentalSchedule'
import { MoneyInput } from '../../components/ui/MoneyInput'

const PLAN_OPTIONS = [
  { value: '', label: 'Selecione um plano' },
  { value: 'DAILY', label: 'Diária' },
  { value: '1M', label: '1 mês' },
  { value: '3M', label: '3 meses' },
  { value: '6M', label: '6 meses' },
  { value: '12M', label: '1 ano' },
  { value: 'CUSTOM', label: 'Personalizado (datas)' },
]

const PLAN_MONTHS: Record<string, number> = { '1M': 1, '3M': 3, '6M': 6, '12M': 12 }

const PAYMENT_METHOD_OPTIONS = [
  { value: '', label: 'Não informado' },
  { value: 'PIX', label: 'PIX' },
  { value: 'CASH', label: 'Dinheiro' },
  { value: 'CREDIT_CARD', label: 'Cartão de Crédito' },
  { value: 'DEBIT_CARD', label: 'Cartão de Débito' },
  { value: 'TRANSFER', label: 'Transferência' },
]

// Término do plano: o dia anterior ao mesmo dia N meses depois
// (26/10 + 1 mês → 25/11). Antes terminava no próprio 26/11, o que contava
// uma ocorrência a mais e gerava uma segunda cobrança só para esse dia.
function addMonths(dateStr: string, months: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const lastDay = new Date(y, m - 1 + months + 1, 0).getDate()
  const end = new Date(y, m - 1 + months, Math.min(d, lastDay))
  end.setDate(end.getDate() - 1)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`
}

function parseMoney(v: string | undefined): number | null {
  const raw = (v ?? '').trim()
  // "1.500,00" ou "380,00" (padrão BR); "380.50" também vale.
  const t = raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) && n > 0 ? n : null
}

function formatDateBR(isoDate: string): string {
  return new Date(isoDate + 'T12:00:00').toLocaleDateString('pt-BR')
}

const schema = z.object({
  // Uma ou mais quadras: cada quadra vira um mensalista independente, com sua
  // própria checagem de conflito de horário.
  courtIds: z.array(z.string()).min(1, 'Selecione ao menos uma quadra'),
  clientName: z.string().min(1, 'Cliente obrigatório'),
  clientId: z.string().optional(),
  clientPhone: z.string().optional(),
  plan: z.string().min(1, 'Selecione um plano'),
  weekdays: z.array(z.number()),
  slots: z.array(z.object({
    startTime: z.string().min(1, 'Horário de início obrigatório'),
    endTime: z.string().min(1, 'Horário de término obrigatório'),
    price: z.coerce.number().min(0).default(0),
    // Dias em que este horário vale; ausente = todos os dias marcados.
    weekdays: z.array(z.number()).optional(),
  }).refine((s) => !s.startTime || !s.endTime || s.endTime > s.startTime, {
    message: 'Horário de término deve ser depois do início',
    path: ['endTime'],
  })).min(1, 'Adicione ao menos um horário'),
  startDate: z.string().min(1, 'Data de início obrigatória'),
  endDate: z.string().optional(),
  paymentMethod: z.string().optional(),
  paymentDay: z.string().optional(),
  // Plano personalizado: valor mensal fixo, em R$ (vazio = calculado pelos horários).
  monthlyPrice: z.string().optional(),
  notes: z.string().optional(),
  allowAnyTime: z.boolean().optional(),
}).superRefine((data, ctx) => {
  const isDaily = data.plan === 'DAILY'
  if (!isDaily && data.weekdays.length === 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Selecione ao menos um dia da semana', path: ['weekdays'] })
  }
  if (!isDaily && data.weekdays.length > 0) {
    // Grade por dia: todo horário cai em algum dia marcado, e todo dia marcado tem horário.
    data.slots.forEach((slot, i) => {
      if (slot.weekdays && !slot.weekdays.some((d) => data.weekdays.includes(d))) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Marque ao menos um dia para este horário', path: ['slots', i, 'startTime'] })
      }
    })
    const emptyDays = data.weekdays.filter((wd) => slotsForWeekday(data.weekdays, data.slots, wd).length === 0)
    if (emptyDays.length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Sem horário em: ${emptyDays.map((d) => WEEKDAY_LABELS[d]).join(', ')}`,
        path: ['weekdays'],
      })
    }
  }
  if (isDaily && !data.endDate) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Informe a data de término para mensalista diário', path: ['endDate'] })
  }
  if (!isDaily && data.monthlyPrice?.trim() && parseMoney(data.monthlyPrice) === null) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Valor mensal inválido', path: ['monthlyPrice'] })
  }
  if (!isDaily && data.paymentDay?.trim()) {
    const paymentDayNum = parseInt(data.paymentDay, 10)
    if (isNaN(paymentDayNum) || paymentDayNum < 1 || paymentDayNum > 31) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Dia de pagamento deve ser entre 1 e 31', path: ['paymentDay'] })
    }
  }
})
type FormData = z.infer<typeof schema>

interface RentalFormProps {
  open: boolean
  onClose: () => void
  onSuccess: () => void
  courts: Court[]
  rental?: Rental
}

/** Seletor de bloco livre. Mantém o horário atual na lista (edição) mesmo que ele não esteja mais na grade. */
function SlotBlockSelect({ value, blocks, disabled, onPick }: {
  value: string
  blocks: { startTime: string; endTime: string }[]
  disabled: boolean
  onPick: (block: { startTime: string; endTime: string } | null) => void
}) {
  const options = [...blocks]
  if (value && !options.some((b) => `${b.startTime}-${b.endTime}` === value)) {
    const [startTime, endTime] = value.split('-')
    options.unshift({ startTime, endTime })
  }
  const placeholder = disabled
    ? 'Marque a quadra e os dias'
    : options.length === 0 ? 'Nenhum horário livre' : 'Selecione o horário'
  return (
    <select
      value={value}
      disabled={disabled}
      onChange={(e) => onPick(options.find((b) => `${b.startTime}-${b.endTime}` === e.target.value) ?? null)}
      className="col-span-3 w-full min-w-0 px-2 py-1.5 text-sm border border-border rounded-lg outline-none focus:border-orange-500 bg-surface text-fg disabled:opacity-60"
    >
      <option value="">{placeholder}</option>
      {options.map((b) => (
        <option key={`${b.startTime}-${b.endTime}`} value={`${b.startTime}-${b.endTime}`}>
          {b.startTime} – {b.endTime}
        </option>
      ))}
    </select>
  )
}

export function RentalForm({ open, onClose, onSuccess, courts, rental }: RentalFormProps) {
  const isEdit = !!rental
  const [selectedWeekdays, setSelectedWeekdays] = useState<number[]>([])
  const [selectedCourtIds, setSelectedCourtIds] = useState<string[]>([])

  const {
    register, handleSubmit, reset, setValue, watch, control,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { courtIds: [], weekdays: [], slots: [{ startTime: '', endTime: '', price: 0 }], plan: '' },
  })

  const { fields, append, remove } = useFieldArray({ control, name: 'slots' })

  // Grade de horários livres por quadra (a mesma da agenda: duração/passo da quadra).
  const [optionsByCourt, setOptionsByCourt] = useState<Record<string, rentalsApi.RentalSlotOptionsDay[]>>({})

  const plan = watch('plan')
  const watchedSlots = watch('slots')
  const startDate = watch('startDate')
  const allowAnyTime = !!watch('allowAnyTime')

  const isDaily = plan === 'DAILY'
  const planSelected = !!plan && plan !== ''
  const showWeekdays = planSelected && !isDaily
  const computedEndDate = !isDaily && PLAN_MONTHS[plan] && startDate
    ? addMonths(startDate, PLAN_MONTHS[plan])
    : null

  // O estabelecimento fica sempre aberto, todo dia da semana (dentro dos
  // turnos ativos) — não há mais restrição de dia pro mensalista.
  const availableDays: Set<number> = new Set([0, 1, 2, 3, 4, 5, 6])

  // Quadras ativas (mais a quadra da locação em edição, mesmo se inativa).
  const selectableCourts = courts.filter((c) => c.active || selectedCourtIds.includes(c.id))

  useEffect(() => {
    if (!open) return
    if (rental) {
      const rentalPlan = rental.paymentFrequency === 'DAILY' ? 'DAILY' : (rental.plan ?? 'CUSTOM')
      const wds = rental.weekdays
      setSelectedWeekdays(wds)
      setSelectedCourtIds(rental.courtId ? [rental.courtId] : [])
      reset({
        courtIds: rental.courtId ? [rental.courtId] : [],
        clientName: rental.clientName,
        clientId: rental.clientId,
        clientPhone: rental.clientPhone ?? '',
        plan: rentalPlan,
        weekdays: wds,
        slots: rental.slots.map(s => ({ ...s, price: Number(s.price) || 0 })),
        startDate: rental.startDate.slice(0, 10),
        endDate: rental.endDate?.slice(0, 10) ?? '',
        paymentMethod: rental.paymentMethod ?? '',
        paymentDay: rental.paymentDay != null ? String(rental.paymentDay) : '',
        monthlyPrice: rental.monthlyPrice != null ? Number(rental.monthlyPrice).toFixed(2).replace('.', ',') : '',
        notes: rental.notes ?? '',
        allowAnyTime: rental.allowAnyTime ?? false,
      })
    } else {
      setSelectedWeekdays([])
      setSelectedCourtIds([])
      reset({
        courtIds: [], clientName: '', clientId: '', clientPhone: '',
        plan: '', weekdays: [],
        slots: [{ startTime: '', endTime: '', price: 0 }],
        startDate: '', endDate: '',
        paymentMethod: '', paymentDay: '', monthlyPrice: '', notes: '', allowAnyTime: false,
      })
    }
  }, [open, rental, reset])

  // Busca os horários livres das quadras marcadas (ignora o próprio mensalista na edição).
  useEffect(() => {
    if (!open || selectedCourtIds.length === 0) return
    let cancelled = false
    Promise.all(
      selectedCourtIds.map((id) =>
        rentalsApi.getSlotOptions(id, rental?.id).then((r) => [id, r.days] as const).catch(() => null),
      ),
    ).then((res) => {
      if (cancelled) return
      setOptionsByCourt(Object.fromEntries(res.filter((r): r is NonNullable<typeof r> => r !== null)))
    })
    return () => { cancelled = true }
  }, [open, selectedCourtIds, rental?.id])

  // Dias em que o horário da linha `i` vale.
  function rowDays(i: number): number[] {
    if (isDaily) return [0, 1, 2, 3, 4, 5, 6]
    const own = watchedSlots?.[i]?.weekdays
    return own && own.length > 0 ? own.filter((d) => selectedWeekdays.includes(d)) : selectedWeekdays
  }

  // Blocos livres para a linha `i`: só os que estão livres em TODOS os dias da
  // linha e em TODAS as quadras marcadas, e que não batem com outra linha.
  function blocksForRow(i: number): { startTime: string; endTime: string }[] {
    const days = rowDays(i)
    const loaded = selectedCourtIds.map((id) => optionsByCourt[id]).filter(Boolean)
    if (days.length === 0 || loaded.length === 0 || loaded.length < selectedCourtIds.length) return []

    const blocks = new Map<string, { startTime: string; endTime: string }>()
    for (const day of loaded[0].find((d) => d.weekday === days[0])?.slots ?? []) {
      blocks.set(`${day.startTime}-${day.endTime}`, { startTime: day.startTime, endTime: day.endTime })
    }
    for (const courtDays of loaded) {
      for (const wd of days) {
        const info = courtDays.find((d) => d.weekday === wd)
        // Mensalista diário não é barrado nos dias em que a quadra fecha.
        if (!info || !info.open) {
          if (isDaily) continue
          return []
        }
        for (const key of [...blocks.keys()]) {
          if (!info.slots.some((s) => `${s.startTime}-${s.endTime}` === key && s.free)) blocks.delete(key)
        }
      }
    }

    // Já escolhido em outra linha com dia em comum → não oferece de novo (nem sobreposto).
    const taken = (watchedSlots ?? []).flatMap((s, j) =>
      j !== i && s.startTime && s.endTime && rowDays(j).some((d) => days.includes(d)) ? [s] : [],
    )
    return [...blocks.values()]
      .filter((b) => !taken.some((t) => b.startTime < t.endTime && b.endTime > t.startTime))
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
  }

  function toggleCourt(id: string) {
    const updated = selectedCourtIds.includes(id)
      ? selectedCourtIds.filter((c) => c !== id)
      : [...selectedCourtIds, id]
    setSelectedCourtIds(updated)
    setValue('courtIds', updated, { shouldValidate: true })
  }

  // Clear weekdays when switching to DAILY
  useEffect(() => {
    if (isDaily) {
      setSelectedWeekdays([])
      setValue('weekdays', [])
    }
  }, [isDaily, setValue])

  // Liga/desliga um dia só para um horário (grade diferente por dia).
  function toggleSlotWeekday(i: number, d: number) {
    const current = watchedSlots?.[i]?.weekdays ?? selectedWeekdays
    const updated = current.includes(d) ? current.filter((x) => x !== d) : [...current, d].sort((a, b) => a - b)
    setValue(`slots.${i}.weekdays`, updated, { shouldValidate: true })
  }

  function toggleWeekday(d: number) {
    if (!availableDays.has(d)) return
    const updated = selectedWeekdays.includes(d)
      ? selectedWeekdays.filter(x => x !== d)
      : [...selectedWeekdays, d].sort((a, b) => a - b)
    setSelectedWeekdays(updated)
    setValue('weekdays', updated, { shouldValidate: true })
  }

  async function onSubmit(data: FormData) {
    const weekdays = isDaily ? [0, 1, 2, 3, 4, 5, 6] : data.weekdays
    const paymentFrequency = isDaily ? 'DAILY' : 'MONTHLY'
    const endDate = computedEndDate ?? (data.endDate || undefined)
    const effectivePlan = isDaily ? 'CUSTOM' : data.plan
    const paymentDayNum = data.paymentDay?.trim() ? parseInt(data.paymentDay, 10) : null

    const base = {
      clientId: data.clientId || undefined,
      clientName: data.clientName,
      clientPhone: data.clientPhone || undefined,
      weekdays,
      // Horário que vale em todos os dias marcados vai sem `weekdays` (formato simples).
      slots: data.slots.map(({ weekdays: own, ...slot }) => {
        const days = isDaily || !own ? [] : own.filter((d) => weekdays.includes(d))
        return days.length > 0 && days.length < weekdays.length ? { ...slot, weekdays: days } : slot
      }),
      startDate: data.startDate,
      endDate,
      plan: effectivePlan,
      paymentMethod: data.paymentMethod || undefined,
      paymentFrequency,
      paymentDay: !isDaily ? paymentDayNum : null,
      monthlyPrice: !isDaily ? parseMoney(data.monthlyPrice) : null,
      notes: data.notes,
      allowAnyTime: !!data.allowAnyTime,
    }

    try {
      if (isEdit) {
        await rentalsApi.updateRental(rental.id, { ...base, courtId: data.courtIds[0] })
        toast.success('Mensalista atualizado')
        onSuccess()
        onClose()
        return
      }

      // Cada quadra vira um mensalista independente — se uma falhar (conflito
      // de horário naquela quadra), as outras continuam valendo.
      const outcomes = await Promise.all(
        data.courtIds.map(async (courtId) => {
          try {
            await rentalsApi.createRental({ ...base, courtId })
            return { courtId, ok: true as const }
          } catch (err) {
            const court = courts.find((c) => c.id === courtId)
            return { courtId, ok: false as const, message: `${court?.name ?? 'Quadra'}: ${errMsg(err) ?? 'erro ao cadastrar'}` }
          }
        }),
      )

      const created = outcomes.filter((o) => o.ok)
      const failed = outcomes.filter((o) => !o.ok)

      if (created.length > 0) {
        toast.success(created.length === 1 ? 'Mensalista cadastrado' : `${created.length} mensalistas cadastrados`)
      }
      failed.forEach((f) => toast.error(f.message))

      if (created.length > 0) {
        onSuccess()
        onClose()
      }
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao salvar mensalista')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Editar Mensalista' : 'Novo Mensalista'}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button onClick={handleSubmit(onSubmit)} loading={isSubmitting}>
            {isEdit ? 'Salvar' : 'Cadastrar'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">

        {/* Quadras — uma locação independente por quadra marcada */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-fg">
              {isEdit ? 'Quadra *' : 'Quadras *'}
            </p>
            {!isEdit && selectableCourts.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  const all = selectedCourtIds.length === selectableCourts.length ? [] : selectableCourts.map((c) => c.id)
                  setSelectedCourtIds(all)
                  setValue('courtIds', all, { shouldValidate: true })
                }}
                className="text-xs font-semibold text-primary-soft-fg hover:text-primary-soft-fg"
              >
                {selectedCourtIds.length === selectableCourts.length ? 'Limpar' : 'Todas as quadras'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {selectableCourts.map((c) => {
              const selected = selectedCourtIds.includes(c.id)
              return (
                <button
                  key={c.id}
                  type="button"
                  // Na edição a locação pertence a uma quadra só — trocar substitui.
                  onClick={() => (isEdit ? (setSelectedCourtIds([c.id]), setValue('courtIds', [c.id], { shouldValidate: true })) : toggleCourt(c.id))}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                    selected
                      ? 'border-orange-500 bg-orange-500 text-white'
                      : 'border-border text-fg hover:border-orange-400'
                  }`}
                >
                  {c.active ? c.name : `${c.name} (inativa)`}
                </button>
              )
            })}
          </div>

          {!isEdit && (
            <p className="text-xs text-fg-muted">
              Cada quadra marcada vira um mensalista próprio, com os mesmos dias e horários.
            </p>
          )}
          {errors.courtIds && <p className="text-xs text-tone-red-fg">{errors.courtIds.message}</p>}
        </div>

        {/* Cliente + Telefone */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <ClientSearchInput
            value={watch('clientName') ?? ''}
            onChange={(name, id) => {
              setValue('clientName', name, { shouldValidate: true })
              setValue('clientId', id)
            }}
            error={errors.clientName?.message}
          />
          <Input
            label="Telefone do cliente"
            placeholder="(11) 99999-9999"
            inputMode="tel"
            {...register('clientPhone')}
            onChange={(e) => setValue('clientPhone', formatPhone(e.target.value))}
          />
        </div>

        {/* Plano — controle principal */}
        <Select
          label="Plano *"
          options={PLAN_OPTIONS}
          error={errors.plan?.message}
          {...register('plan')}
        />

        {/* Dias da semana — apenas para planos mensais, após plano selecionado */}
        {showWeekdays && (
          <div>
            <p className="text-sm font-medium text-fg mb-1.5">Dias da semana *</p>
            <div className="flex gap-2 flex-wrap">
              {WEEKDAY_LABELS.map((label, i) => {
                const isAvailable = availableDays.has(i)
                const isSelected = selectedWeekdays.includes(i)
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => toggleWeekday(i)}
                    disabled={!isAvailable}
                    title={!isAvailable ? 'Sem funcionamento nesta quadra' : undefined}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                      !isAvailable
                        ? 'bg-surface-hover text-fg-muted border-border cursor-not-allowed'
                        : isSelected
                        ? 'bg-orange-500 text-white border-orange-500'
                        : 'bg-surface text-fg border-border hover:border-orange-300'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
            {errors.weekdays && (
              <p className="text-xs text-tone-red-fg mt-1">{errors.weekdays.message}</p>
            )}
          </div>
        )}

        {/* Horários e Valores */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-medium text-fg">Horários e Valores *</p>
            <button
              type="button"
              onClick={() => append({ startTime: '', endTime: '', price: 0 })}
              className="flex items-center gap-1 text-xs text-orange-500 hover:text-primary-soft-fg font-medium"
            >
              <Plus size={13} /> Adicionar horário
            </button>
          </div>

          <div className="bg-surface-hover rounded-xl p-3 flex flex-col gap-2">
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_minmax(0,1fr)_auto] gap-1.5 sm:gap-2 items-center px-1">
              {allowAnyTime ? (
                <>
                  <span className="text-xs font-semibold text-fg-muted">Início</span>
                  <span className="text-xs text-fg-muted w-4 text-center">–</span>
                  <span className="text-xs font-semibold text-fg-muted">Fim</span>
                </>
              ) : (
                <span className="col-span-3 text-xs font-semibold text-fg-muted">Horário livre</span>
              )}
              <span className="text-xs font-semibold text-fg-muted">Valor</span>
              <span className="w-6" />
            </div>

            {fields.map((field, i) => (
              <div key={field.id} className="flex flex-col gap-1">
                <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_minmax(0,1fr)_auto] gap-1.5 sm:gap-2 items-center">
                  {allowAnyTime ? (
                    <>
                      <input
                        type="time"
                        {...register(`slots.${i}.startTime`)}
                        className="w-full min-w-0 px-2 py-1.5 text-sm border border-border rounded-lg outline-none focus:border-orange-500 bg-surface text-fg"
                      />
                      <span className="text-fg-muted text-sm text-center">–</span>
                      <input
                        type="time"
                        {...register(`slots.${i}.endTime`)}
                        className="w-full min-w-0 px-2 py-1.5 text-sm border border-border rounded-lg outline-none focus:border-orange-500 bg-surface text-fg"
                      />
                    </>
                  ) : (
                    <SlotBlockSelect
                      value={watchedSlots?.[i]?.startTime && watchedSlots?.[i]?.endTime ? `${watchedSlots[i].startTime}-${watchedSlots[i].endTime}` : ''}
                      blocks={blocksForRow(i)}
                      disabled={selectedCourtIds.length === 0 || rowDays(i).length === 0}
                      onPick={(b) => {
                        setValue(`slots.${i}.startTime`, b?.startTime ?? '', { shouldValidate: true, shouldDirty: true })
                        setValue(`slots.${i}.endTime`, b?.endTime ?? '', { shouldValidate: true, shouldDirty: true })
                      }}
                    />
                  )}
                  <MoneyInput
                    bare
                    value={watchedSlots?.[i]?.price ?? 0}
                    onValueChange={(v) => setValue(`slots.${i}.price`, v ?? 0, { shouldDirty: true })}
                    className="w-full min-w-0 px-2 py-1.5 text-sm border border-border rounded-lg outline-none focus:border-orange-500 bg-surface text-fg"
                  />
                  <button
                    type="button"
                    onClick={() => remove(i)}
                    disabled={fields.length === 1}
                    className="p-1.5 text-fg-muted hover:text-tone-red-fg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                {showWeekdays && selectedWeekdays.length > 1 && (
                  <div className="flex items-center gap-1 flex-wrap pl-1">
                    <span className="text-[11px] text-fg-muted mr-1">Dias:</span>
                    {selectedWeekdays.map((d) => {
                      const on = slotsForWeekday(selectedWeekdays, [watchedSlots?.[i] ?? {}], d).length > 0
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => toggleSlotWeekday(i, d)}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors ${
                            on
                              ? 'bg-orange-500 text-white border-orange-500'
                              : 'bg-surface text-fg-muted border-border hover:border-orange-300'
                          }`}
                        >
                          {WEEKDAY_LABELS[d]}
                        </button>
                      )
                    })}
                  </div>
                )}
                {(errors.slots?.[i]?.startTime?.message || errors.slots?.[i]?.endTime?.message) && (
                  <p className="text-xs text-tone-red-fg pl-1">
                    {errors.slots?.[i]?.endTime?.message ?? errors.slots?.[i]?.startTime?.message}
                  </p>
                )}
              </div>
            ))}
          </div>
          {showWeekdays && selectedWeekdays.length > 1 && (
            <p className="text-xs text-fg-muted mt-1">
              Cada horário vale em todos os dias marcados. Desmarque os dias em que ele não acontece (ex.: 4 horários na segunda, 1 na sexta).
            </p>
          )}
          {errors.slots?.root?.message && (
            <p className="text-xs text-tone-red-fg mt-1">{errors.slots.root.message}</p>
          )}
          <label className="flex items-start gap-2 mt-3 cursor-pointer">
            <input type="checkbox" {...register('allowAnyTime')} className="mt-0.5 accent-orange-500" />
            <span className="text-sm text-fg">
              Liberar qualquer horário do dia
              <span className="block text-xs text-fg-muted">
                O mensalista pode ficar em horários fechados ao público (ex.: 12:00), sem a checagem do horário de funcionamento da quadra.
              </span>
            </span>
          </label>
        </div>

        {/* Período — varia conforme plano */}
        {isDaily && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Data de início *" type="date" error={errors.startDate?.message} {...register('startDate')} />
            <Input label="Data de término *" type="date" error={errors.endDate?.message} {...register('endDate')} />
          </div>
        )}

        {!isDaily && planSelected && PLAN_MONTHS[plan] && (
          <>
            <Input label="Data de início *" type="date" error={errors.startDate?.message} {...register('startDate')} />
            {computedEndDate && (
              <div className="bg-primary-soft border border-border rounded-lg px-4 py-3 text-sm text-primary-soft-fg">
                Término previsto: <strong>{formatDateBR(computedEndDate)}</strong>
                {' '}({PLAN_MONTHS[plan]} mês{PLAN_MONTHS[plan] > 1 ? 'es' : ''})
              </div>
            )}
          </>
        )}

        {!isDaily && planSelected && !PLAN_MONTHS[plan] && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Data de início *" type="date" error={errors.startDate?.message} {...register('startDate')} />
            <Input label="Data de término (opcional)" type="date" {...register('endDate')} />
          </div>
        )}

        {/* Pagamento */}
        {planSelected && (
          <div className="border border-border rounded-xl p-4 flex flex-col gap-4">
            <p className="text-sm font-semibold text-fg">Pagamento</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select label="Forma de pagamento" options={PAYMENT_METHOD_OPTIONS} {...register('paymentMethod')} />
              {!isDaily && (
                <Input
                  label="Dia de vencimento (1-31)"
                  type="number"
                  min={1}
                  max={31}
                  placeholder="ex: 5"
                  error={errors.paymentDay?.message}
                  {...register('paymentDay')}
                />
              )}
            </div>
            {!isDaily && (
              <div className="flex flex-col gap-1">
                <MoneyInput
                  label="Valor mensal fixo (opcional)"
                  optional
                  placeholder="ex: R$ 380,00"
                  error={errors.monthlyPrice?.message}
                  value={watch('monthlyPrice')}
                  onValueChange={(v) => setValue('monthlyPrice', v === null ? '' : v.toFixed(2).replace('.', ','), { shouldDirty: true })}
                />
                <p className="text-xs text-fg-muted">
                  Preenchido, cada mês cobra este valor, tenha 4 ou 5 jogos. Vazio, cobra os jogos do mês × valor do horário.
                </p>
              </div>
            )}
          </div>
        )}

        <Textarea
          label="Observações"
          {...register('notes')}
          placeholder="Ex: Professor de Beach Tennis, turma avançada"
        />
      </div>
    </Modal>
  )
}

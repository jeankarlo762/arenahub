import { useState, useEffect } from 'react'
import { Flame } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Textarea } from '../../components/ui/Textarea'
import { DatePicker } from '../../components/ui/DatePicker'
import { Spinner } from '../../components/ui/Spinner'
import type { Court, AvailabilitySlot } from '../../types/court'
import * as courtsApi from '../../api/courts.api'
import * as bookingsApi from '../../api/bookings.api'
import { formatCurrency, formatPhone, formatPersonName } from '../../utils/format'
import { toInputDate, timeToMinutes } from '../../utils/date'
import { groupSlotsByShift, effectivePriceOf } from '../../utils/shifts'

const schema = z.object({
  courtId: z.string().min(1, 'Quadra obrigatória'),
  date: z.string().min(1, 'Data obrigatória'),
  customerName: z.string().min(1, 'Nome obrigatório'),
  customerPhone: z.string().refine((v) => v.replace(/\D/g, '').length >= 10, 'Telefone obrigatório — informe DDD + número'),
  customerEmail: z.string().email('Email inválido').optional().or(z.literal('')),
  notes: z.string().optional(),
})

type FormData = z.infer<typeof schema>

interface BookingFormProps {
  open: boolean
  onClose: () => void
  onSuccess: () => void
  courts: Court[]
  preSelect?: { courtId: string; date: string; startTimes: string[] }
}


export function BookingForm({ open, onClose, onSuccess, courts, preSelect }: BookingFormProps) {
  const [selectedCourt, setSelectedCourt] = useState<Court | null>(null)
  const [slots, setSlots] = useState<AvailabilitySlot[]>([])
  const [loadingSlots, setLoadingSlots] = useState(false)
  const [selectedTimes, setSelectedTimes] = useState<string[]>([])
  const [slotsError, setSlotsError] = useState('')
  // Horário clicado na agenda: fica guardado para ser marcado assim que os
  // horários da quadra/data carregarem (inclusive se trocar de quadra), até o
  // usuário mexer na seleção.
  const [pendingTimes, setPendingTimes] = useState<string[]>([])
  const [pendingMiss, setPendingMiss] = useState('')

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) })

  const courtId = watch('courtId')
  const date = watch('date')

  useEffect(() => {
    if (!open) {
      reset()
      setSelectedCourt(null)
      setSlots([])
      setSelectedTimes([])
      setSlotsError('')
      setPendingTimes([])
      setPendingMiss('')
    } else if (preSelect) {
      reset({ courtId: preSelect.courtId, date: preSelect.date })
      setPendingTimes(preSelect.startTimes)
      setPendingMiss('')
      // Veio da agenda sem quadra (Semana/Dia mostram todas): escolhe a
      // primeira quadra ativa com o horário clicado livre.
      if (!preSelect.courtId) pickCourtFor(preSelect.date, preSelect.startTimes)
    } else {
      // Fresh booking — ensure no fields are pre-filled from a previous open
      reset({ courtId: '', date: '', customerName: '', customerPhone: '', customerEmail: '', notes: '' })
      setSelectedCourt(null)
      setSlots([])
      setSelectedTimes([])
      setSlotsError('')
      setPendingTimes([])
      setPendingMiss('')
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, reset, preSelect])

  async function pickCourtFor(day: string, times: string[]) {
    const active = courts.filter((c) => c.active)
    if (active.length === 0) return
    if (times.length > 0) {
      for (const c of active) {
        try {
          const av = await courtsApi.getCourtAvailability(c.id, day)
          if (matchTimes(av.slots ?? [], times).length > 0) {
            setValue('courtId', c.id, { shouldValidate: true })
            return
          }
        } catch { /* tenta a próxima quadra */ }
      }
    }
    setValue('courtId', active[0].id, { shouldValidate: true })
  }

  useEffect(() => {
    const court = courts.find((c) => c.id === courtId) ?? null
    setSelectedCourt(court)
    setSlots([])
    setSelectedTimes([])
  }, [courtId, courts])

  useEffect(() => {
    if (!courtId || !date) return
    setLoadingSlots(true)
    setSelectedTimes([])
    courtsApi
      .getCourtAvailability(courtId, date)
      .then((av) => {
        const newSlots = av.slots ?? []
        setSlots(newSlots)
        if (pendingTimes.length > 0) {
          const valid = matchTimes(newSlots, pendingTimes)
          setSelectedTimes(valid)
          setPendingMiss(valid.length > 0 ? '' : `${pendingTimes.join(', ')} não está livre nesta quadra — escolha outro horário`)
        }
      })
      .catch(() => setSlots([]))
      .finally(() => setLoadingSlots(false))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courtId, date])

  function toggleSlot(startTime: string) {
    setSlotsError('')
    setPendingTimes([])
    setPendingMiss('')
    const clicked = slots.find((s) => s.startTime === startTime)
    setSelectedTimes((prev) => {
      if (prev.includes(startTime)) return prev.filter((t) => t !== startTime)
      // Sessão rotativa é escolhida sozinha (inscreve um participante nela);
      // escolher um horário normal tira a sessão rotativa da seleção.
      if (clicked?.rotating) return [startTime]
      return [...prev.filter((t) => !slots.find((s) => s.startTime === t)?.rotating), startTime]
    })
  }

  const rotatingChoice = slots.find((s) => s.rotating && selectedTimes.includes(s.startTime)) ?? null

  const chosenSlotsSorted = slots
    .filter((s) => selectedTimes.includes(s.startTime))
    .sort((a, b) => a.startTime.localeCompare(b.startTime))

  // O valor de cada horário já vem da disponibilidade com a faixa da arena
  // aplicada (horário nobre / promoção); o preço da quadra é só o fallback.
  // A promoção do turno (Manhã/Tarde/Noite) entra por cima quando a seleção
  // atual reúne 2+ horários dele — com 1 só, vale o preço normal do turno.
  const fallbackPrice = selectedCourt ? Number(selectedCourt.pricePerSlot) : 0
  const priceOf = (slot: AvailabilitySlot) => effectivePriceOf({ ...slot, price: slot.price ?? fallbackPrice }, chosenSlotsSorted)

  const selectionCount = chosenSlotsSorted.length
  const totalPrice = chosenSlotsSorted.reduce((sum, s) => sum + priceOf(s), 0)

  async function onSubmit(data: FormData) {
    if (selectionCount === 0) {
      setSlotsError('Selecione ao menos um horário')
      return
    }

    // Rotativo: inscreve o cliente como participante da sessão.
    if (rotatingChoice) {
      try {
        await bookingsApi.joinRotating({
          courtId: data.courtId,
          date: data.date,
          startTime: rotatingChoice.startTime,
          customerName: data.customerName,
          customerPhone: data.customerPhone || null,
          friends: [],
        })
        toast.success(`${data.customerName} inscrito no rotativo`)
        onSuccess()
      } catch (err) {
        toast.error((err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erro ao inscrever no rotativo')
      }
      return
    }

    const itemsToCreate = chosenSlotsSorted.map((s) => ({ startTime: s.startTime, endTime: s.endTime, totalPrice: priceOf(s) }))

    const results = await Promise.allSettled(
      itemsToCreate.map((item) =>
        bookingsApi.createBooking({
          courtId: data.courtId,
          customerName: data.customerName,
          customerPhone: data.customerPhone || '',
          customerEmail: data.customerEmail || undefined,
          date: data.date,
          startTime: item.startTime,
          endTime: item.endTime,
          totalPrice: item.totalPrice,
          notes: data.notes,
        }),
      ),
    )

    const ok = results.filter((r) => r.status === 'fulfilled').length
    const failedIndexes = results
      .map((r, i) => (r.status === 'rejected' ? i : -1))
      .filter((i) => i !== -1)

    if (ok > 0) {
      toast.success(ok > 1 ? `${ok} agendamentos criados` : 'Agendamento criado')
      onSuccess()
    }
    if (failedIndexes.length > 0) {
      const firstMsg = (results[failedIndexes[0]] as PromiseRejectedResult).reason?.response?.data?.message
      const failedTimes = failedIndexes.map((i) => itemsToCreate[i].startTime)
      toast.error(
        failedIndexes.length === itemsToCreate.length
          ? (firstMsg ?? 'Nenhum horário pôde ser reservado')
          : `Conflito em ${failedTimes.join(', ')} — não foram reservados`,
      )
      if (ok === 0 && courtId && date) {
        setSelectedTimes(failedTimes)
        courtsApi
          .getCourtAvailability(courtId, date)
          .then((av) => setSlots(av.slots ?? []))
          .catch(() => {})
      }
    }
    if (ok > 0) onClose()
  }

  const availableSlots = slots.filter((s) => s.available)
  const todayStr = toInputDate(new Date())

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Novo Agendamento"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>Cancelar</Button>
          <Button
            onClick={handleSubmit(onSubmit)}
            loading={isSubmitting}
            disabled={selectionCount === 0}
          >
            {selectionCount > 1
              ? `Confirmar ${selectionCount} horários — ${formatCurrency(totalPrice)}`
              : `Confirmar — ${formatCurrency(totalPrice)}`}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Select
          label="Quadra"
          placeholder="Selecione a quadra"
          options={courts.filter((c) => c.active).map((c) => ({ value: c.id, label: c.name }))}
          error={errors.courtId?.message}
          {...register('courtId')}
        />

        {selectedCourt && (
          <p className="text-xs text-fg-muted">
            {selectedCourt.slotMinutes} min por slot · {formatCurrency(Number(selectedCourt.pricePerSlot))} / slot
          </p>
        )}

        <DatePicker
          label="Data"
          min={todayStr}
          disabled={!courtId}
          error={errors.date?.message}
          {...register('date')}
        />

        {date && courtId && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <label className="text-sm font-medium text-fg">
                Horários
                {selectionCount > 0 && (
                  <span className="ml-2 text-xs font-normal text-orange-600">
                    {selectionCount} selecionado(s)
                  </span>
                )}
              </label>
              {selectionCount > 1 && (
                <button
                  type="button"
                  onClick={() => setSelectedTimes([])}
                  className="text-xs text-gray-400 dark:text-gray-500 hover:text-red-500 transition-colors"
                >
                  Limpar seleção
                </button>
              )}
            </div>

            {loadingSlots ? (
              <div className="flex items-center gap-2 py-3">
                <Spinner size="sm" className="text-orange-500" />
                <span className="text-sm text-gray-400 dark:text-gray-500">Carregando horários...</span>
              </div>
            ) : null}
            {!loadingSlots && pendingMiss && (
              <p className="text-xs text-tone-amber-fg">{pendingMiss}</p>
            )}
            {loadingSlots ? null : availableSlots.length === 0 ? (
              <p className="text-sm text-gray-400 dark:text-gray-500 py-3 bg-gray-50 dark:bg-gray-800 rounded-lg text-center">
                Nenhum horário disponível nesta data
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                {groupSlotsByShift(slots).map((group) => (
                  <div key={group.key} className="flex flex-col gap-1.5">
                    {group.key !== 'OUTROS' || slots.some((s) => s.shiftKey) ? (
                      <p className="text-[11px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wide">{group.label}</p>
                    ) : null}
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                      {group.slots.map((slot) => {
                        const isSelected = selectedTimes.includes(slot.startTime)
                        const isAvailable = slot.available
                        const premium = isAvailable && slot.premium
                        const displayPrice = isSelected ? priceOf(slot) : Number(slot.price ?? 0)
                        const showsShiftPromo = isSelected && displayPrice < Number(slot.price ?? 0)
                        return (
                          <button
                            key={slot.startTime}
                            type="button"
                            disabled={!isAvailable}
                            onClick={() => isAvailable && toggleSlot(slot.startTime)}
                            title={premium ? `${slot.periodLabel ?? 'Horário mais desejado'}` : undefined}
                            className={`rounded-lg px-2 py-2 text-center text-xs font-medium transition-all ${
                              !isAvailable
                                ? 'bg-gray-100 dark:bg-gray-700 text-gray-300 dark:text-gray-600 border border-gray-200 dark:border-gray-700 cursor-not-allowed line-through'
                                : isSelected
                                ? `bg-orange-500 text-white shadow-sm ${premium ? 'border-2 border-amber-400' : 'border border-orange-500'}`
                                : premium
                                ? 'bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-300 border-2 border-amber-400 dark:border-amber-600 hover:bg-amber-100 dark:hover:bg-amber-900/40'
                                : 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-700 hover:border-orange-400 hover:bg-orange-50 dark:hover:bg-orange-900/20'
                            }`}
                          >
                            <span className="flex items-center justify-center gap-1 text-[11px] whitespace-nowrap">
                              {premium && <Flame size={10} className={`shrink-0 ${isSelected ? 'text-white' : 'text-amber-500'}`} />}
                              {slot.startTime} - {slot.endTime}
                            </span>
                            {slot.rotating && (
                              <span className="block text-[10px] leading-tight font-semibold">
                                Rotativo · {slot.spotsLeft == null ? 'vagas livres' : slot.spotsLeft === 0 ? 'Esgotado' : `${slot.spotsLeft} vagas`}
                              </span>
                            )}
                            {isAvailable && displayPrice > 0 && (
                              <span className="block text-[10px] leading-tight">
                                {(slot.promo || showsShiftPromo) && (
                                  <span className={`line-through mr-1 ${isSelected ? 'text-white/70' : 'text-gray-400'}`}>
                                    {formatCurrency(Number(slot.basePrice ?? slot.price))}
                                  </span>
                                )}
                                <span className={(slot.promo || showsShiftPromo) && !isSelected ? 'font-semibold text-green-600 dark:text-green-400' : ''}>
                                  {formatCurrency(displayPrice)}
                                </span>
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {slotsError && (
              <p className="text-xs text-red-500 dark:text-red-400">{slotsError}</p>
            )}
          </div>
        )}

        <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
          <p className="text-xs font-semibold text-fg-muted uppercase mb-3">Dados do Cliente</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Nome" placeholder="Nome do cliente" error={errors.customerName?.message} {...register('customerName', { onBlur: (e) => setValue('customerName', formatPersonName(e.target.value)) })} />
            <Input
              label="Telefone"
              placeholder="(11) 99999-9999"
              inputMode="tel"
              error={errors.customerPhone?.message}
              {...register('customerPhone')}
              onChange={(e) => setValue('customerPhone', formatPhone(e.target.value), { shouldValidate: !!errors.customerPhone })}
            />
            <Input
              label="Email (opcional)"
              type="email"
              placeholder="email@gmail.com"
              className="sm:col-span-2"
              error={errors.customerEmail?.message}
              {...register('customerEmail')}
            />
          </div>
        </div>

        <Textarea label="Observações (opcional)" {...register('notes')} />
      </div>
    </Modal>
  )
}

/**
 * Converte os horários clicados na agenda nos horários livres da quadra: vale o
 * início exato ou o horário livre que contém o ponto clicado (ex.: clique em
 * 08:30 numa quadra de slots de 1h que começa às 08:00).
 */
function matchTimes(slots: AvailabilitySlot[], times: string[]): string[] {
  const out: string[] = []
  for (const t of times) {
    const m = timeToMinutes(t)
    const hit =
      slots.find((s) => s.available && s.startTime === t) ??
      slots.find((s) => s.available && timeToMinutes(s.startTime) <= m && m < timeToMinutes(s.endTime))
    if (hit && !out.includes(hit.startTime)) out.push(hit.startTime)
  }
  return out
}

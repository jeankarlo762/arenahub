import { useState, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Textarea } from '../../components/ui/Textarea'
import { DatePicker } from '../../components/ui/DatePicker'
import { ClientSearchInput } from '../../components/ClientSearchInput'
import type { Court } from '../../types/court'
import * as bookingsApi from '../../api/bookings.api'
import { formatCurrency, formatPhone } from '../../utils/format'
import { toInputDate } from '../../utils/date'
import { errMsg } from '../../utils/apiError'
import { MoneyInput } from '../../components/ui/MoneyInput'

const schema = z.object({
  courtIds: z.array(z.string()).min(1, 'Selecione ao menos uma quadra'),
  date: z.string().min(1, 'Data obrigatória'),
  startTime: z.string().min(1, 'Horário de início obrigatório'),
  endTime: z.string().min(1, 'Horário de término obrigatório'),
  totalPrice: z.coerce.number<number>().min(0, 'Valor deve ser >= 0'),
  clientName: z.string().min(1, 'Cliente obrigatório'),
  clientId: z.string().optional(),
  clientPhone: z.string().refine((v) => v.replace(/\D/g, '').length >= 10, 'Telefone obrigatório — informe DDD + número'),
  clientEmail: z.string().email('Email inválido').optional().or(z.literal('')),
  notes: z.string().optional(),
}).refine((d) => !d.startTime || !d.endTime || d.endTime > d.startTime, {
  message: 'Horário de término deve ser depois do início',
  path: ['endTime'],
})

type FormData = z.infer<typeof schema>

interface AdHocBookingFormProps {
  open: boolean
  onClose: () => void
  onSuccess: () => void
  courts: Court[]
}

// Reserva fora do padrão da grade: horário livre, várias quadras de uma vez
// e um valor total negociado (dividido igualmente entre as quadras) — ex.:
// um professor alugando 2 quadras ao mesmo tempo pra uma confraternização.
// Cada quadra vira uma reserva independente, mesmo padrão do RentalForm.
export function AdHocBookingForm({ open, onClose, onSuccess, courts }: AdHocBookingFormProps) {
  const [selectedCourtIds, setSelectedCourtIds] = useState<string[]>([])

  const {
    register, handleSubmit, reset, setValue, watch,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { courtIds: [], date: '', startTime: '', endTime: '', totalPrice: 0, clientName: '', notes: 'Agendamento avulso' },
  })

  useEffect(() => {
    if (open) {
      setSelectedCourtIds([])
      reset({
        courtIds: [], date: toInputDate(new Date()), startTime: '', endTime: '', totalPrice: 0,
        clientName: '', clientId: '', clientPhone: '', clientEmail: '', notes: 'Agendamento avulso',
      })
    }
  }, [open, reset])

  const selectableCourts = courts.filter((c) => c.active)
  const totalPrice = watch('totalPrice')
  const pricePerCourt = selectedCourtIds.length > 0 ? Number(totalPrice || 0) / selectedCourtIds.length : 0

  function toggleCourt(id: string) {
    const updated = selectedCourtIds.includes(id)
      ? selectedCourtIds.filter((c) => c !== id)
      : [...selectedCourtIds, id]
    setSelectedCourtIds(updated)
    setValue('courtIds', updated, { shouldValidate: true })
  }

  function toggleAll() {
    const all = selectedCourtIds.length === selectableCourts.length ? [] : selectableCourts.map((c) => c.id)
    setSelectedCourtIds(all)
    setValue('courtIds', all, { shouldValidate: true })
  }

  async function onSubmit(data: FormData) {
    // Divide o valor total igualmente entre as quadras — a sobra de
    // centavos (se a divisão não for exata) fica na última, pra soma bater
    // certinho com o valor negociado nos relatórios financeiros.
    const totalCents = Math.round(data.totalPrice * 100)
    const n = data.courtIds.length
    const baseCents = Math.floor(totalCents / n)
    const remainderCents = totalCents - baseCents * n

    const outcomes = await Promise.all(
      data.courtIds.map(async (courtId, index) => {
        const shareCents = baseCents + (index === n - 1 ? remainderCents : 0)
        try {
          await bookingsApi.createBooking({
            courtId,
            customerName: data.clientName,
            customerPhone: data.clientPhone || '',
            customerEmail: data.clientEmail || undefined,
            date: data.date,
            startTime: data.startTime,
            endTime: data.endTime,
            totalPrice: shareCents / 100,
            notes: data.notes,
          })
          return { courtId, ok: true as const }
        } catch (err) {
          const court = courts.find((c) => c.id === courtId)
          return { courtId, ok: false as const, message: `${court?.name ?? 'Quadra'}: ${errMsg(err) ?? 'erro ao agendar'}` }
        }
      }),
    )

    const created = outcomes.filter((o) => o.ok)
    const failed = outcomes.filter((o) => !o.ok)

    if (created.length > 0) {
      toast.success(created.length === 1 ? 'Agendamento avulso criado' : `${created.length} agendamentos avulsos criados`)
    }
    failed.forEach((f) => toast.error(f.message))

    if (created.length > 0) {
      onSuccess()
      onClose()
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Agendamento avulso"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>Cancelar</Button>
          <Button onClick={handleSubmit(onSubmit)} loading={isSubmitting}>Confirmar</Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <p className="text-xs text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-800 rounded-lg px-3 py-2">
          Use pra reservas fora do padrão da quadra — ex.: um evento que ocupa várias quadras ao mesmo tempo por um valor negociado.
        </p>

        {/* Quadras — uma reserva independente por quadra marcada */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Quadras *</p>
            {selectableCourts.length > 1 && (
              <button
                type="button"
                onClick={toggleAll}
                className="text-xs font-semibold text-orange-600 hover:text-orange-700"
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
                  onClick={() => toggleCourt(c.id)}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                    selected
                      ? 'border-orange-500 bg-orange-500 text-white'
                      : 'border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:border-orange-400'
                  }`}
                >
                  {c.name}
                </button>
              )
            })}
          </div>
          {errors.courtIds && <p className="text-xs text-red-500">{errors.courtIds.message}</p>}
        </div>

        {/* Data + horário livre (não precisa bater com a grade da quadra) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <DatePicker label="Data *" min={toInputDate(new Date())} error={errors.date?.message} {...register('date')} />
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Início *</label>
            <input
              type="time"
              {...register('startTime')}
              className="w-full rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-2 text-sm outline-none focus:border-orange-400 focus:ring-1 focus:ring-orange-200 bg-white dark:bg-gray-800 dark:text-gray-100"
            />
            {errors.startTime && <p className="text-xs text-red-500 mt-1">{errors.startTime.message}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Término *</label>
            <input
              type="time"
              {...register('endTime')}
              className="w-full rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-2 text-sm outline-none focus:border-orange-400 focus:ring-1 focus:ring-orange-200 bg-white dark:bg-gray-800 dark:text-gray-100"
            />
            {errors.endTime && <p className="text-xs text-red-500 mt-1">{errors.endTime.message}</p>}
          </div>
        </div>

        {/* Valor negociado — dividido entre as quadras selecionadas */}
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Valor total negociado *</label>
          <MoneyInput
            bare
            value={totalPrice}
            onValueChange={(v) => setValue('totalPrice', v ?? 0, { shouldDirty: true, shouldValidate: !!errors.totalPrice })}
            className="w-full rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-2 text-sm outline-none focus:border-orange-400 focus:ring-1 focus:ring-orange-200 bg-white dark:bg-gray-800 dark:text-gray-100"
          />
          {errors.totalPrice && <p className="text-xs text-red-500 mt-1">{errors.totalPrice.message}</p>}
          {selectedCourtIds.length > 1 && (
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
              {formatCurrency(pricePerCourt)} por quadra ({selectedCourtIds.length} quadras)
            </p>
          )}
        </div>

        {/* Cliente */}
        <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
          <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase mb-3">Dados do Cliente</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <ClientSearchInput
              value={watch('clientName') ?? ''}
              onChange={(name, id) => { setValue('clientName', name, { shouldValidate: true }); setValue('clientId', id) }}
              error={errors.clientName?.message}
            />
            <Input
              label="Telefone"
              placeholder="(11) 99999-9999"
              inputMode="tel"
              error={errors.clientPhone?.message}
              {...register('clientPhone')}
              onChange={(e) => setValue('clientPhone', formatPhone(e.target.value), { shouldValidate: !!errors.clientPhone })}
            />
            <Input
              label="Email (opcional)"
              type="email"
              placeholder="email@gmail.com"
              className="sm:col-span-2"
              error={errors.clientEmail?.message}
              {...register('clientEmail')}
            />
          </div>
        </div>

        <Textarea label="Observações" {...register('notes')} />
      </div>
    </Modal>
  )
}

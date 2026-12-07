import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { AlertTriangle } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Textarea } from '../../components/ui/Textarea'
import type { Booking } from '../../types/booking'
import * as bookingsApi from '../../api/bookings.api'
import { formatCurrency } from '../../utils/format'
import { toInputDate } from '../../utils/date'
import { PAYMENT_METHOD_LABELS } from '../../utils/format'
import { MoneyInput } from '../../components/ui/MoneyInput'

const schema = z.object({
  amount: z.coerce.number<number>().positive('Valor obrigatório'),
  method: z.enum(['CASH', 'CREDIT_CARD', 'DEBIT_CARD', 'PIX', 'TRANSFER']),
  paidAt: z.string().optional(),
  notes: z.string().optional(),
})

type FormData = z.infer<typeof schema>

interface PaymentFormProps {
  open: boolean
  onClose: () => void
  onSuccess: () => void
  booking: Booking
}

export function PaymentForm({ open, onClose, onSuccess, booking }: PaymentFormProps) {
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      amount: Number(booking.totalPrice),
      method: 'PIX',
      paidAt: toInputDate(new Date()),
    },
  })

  const amount = Number(watch('amount'))
  const totalPrice = Number(booking.totalPrice)
  const amountDiverges = totalPrice > 0 && Number.isFinite(amount) && Math.abs(amount - totalPrice) / totalPrice > 0.2

  // Só pra dividir o valor total entre quem vai pagar — não é enviado pro
  // backend, é só uma conta de apoio mostrada ao lado do valor do agendamento.
  const [payers, setPayers] = useState(1)
  const perPayerAmount = payers > 1 ? totalPrice / payers : null

  useEffect(() => {
    if (open) {
      reset({ amount: Number(booking.totalPrice), method: 'PIX', paidAt: toInputDate(new Date()) })
      setPayers(1)
    }
  }, [booking.id, open, reset])

  async function onSubmit(data: FormData) {
    try {
      await bookingsApi.createPayment(booking.id, {
        amount: data.amount,
        method: data.method,
        paidAt: data.paidAt || undefined,
        notes: data.notes,
      })
      toast.success('Pagamento registrado')
      onSuccess()
      onClose()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
      toast.error(msg ?? 'Erro ao registrar pagamento')
    }
  }

  const methodOptions = Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => ({ value, label }))

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Registrar Pagamento"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>Cancelar</Button>
          <Button onClick={handleSubmit(onSubmit)} loading={isSubmitting}>Salvar</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-3 text-sm flex items-center justify-between gap-3">
          <div>
            <p className="text-gray-600 dark:text-gray-400">Valor do agendamento</p>
            <p className="font-semibold text-lg text-gray-900 dark:text-gray-100">{formatCurrency(totalPrice)}</p>
          </div>
          {perPayerAmount !== null && (
            <div className="text-right">
              <p className="text-gray-600 dark:text-gray-400">{formatCurrency(perPayerAmount)} por pagante</p>
              <p className="text-xs text-gray-400 dark:text-gray-500">{payers} pagantes</p>
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <MoneyInput
            label="Valor pago"
            error={errors.amount?.message}
            value={watch('amount')}
            onValueChange={(v) => setValue('amount', v ?? 0, { shouldDirty: true, shouldValidate: !!errors.amount })}
          />
          <Input
            label="Pagantes"
            type="number"
            min={1}
            step={1}
            value={payers}
            onChange={(e) => setPayers(Math.max(1, Math.floor(Number(e.target.value)) || 1))}
          />
        </div>
        {amountDiverges && (
          <div className="flex items-start gap-2 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 rounded-lg p-2.5">
            <AlertTriangle size={14} className="text-amber-500 mt-0.5 shrink-0" />
            <p className="text-xs text-amber-700 dark:text-amber-400">
              O valor informado difere em mais de 20% do valor do agendamento ({formatCurrency(totalPrice)}). Confira antes de salvar.
            </p>
          </div>
        )}
        <Select
          label="Método"
          options={methodOptions}
          error={errors.method?.message}
          {...register('method')}
        />
        <Input label="Data do pagamento" type="date" {...register('paidAt')} />
        <Textarea label="Observações" {...register('notes')} />
      </div>
    </Modal>
  )
}
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { ArrowLeft } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Textarea } from '../../components/ui/Textarea'
import { ClientSearchInput } from '../../components/ClientSearchInput'
import type { BarOrder } from '../../types/bar'
import * as barApi from '../../api/bar.api'
import { errMsg } from '../../utils/apiError'
import { formatPhone } from '../../utils/format'

// O número da comanda é automático: o sistema escolhe o menor número livre
// ao abrir (ver backend/src/services/bar.service.ts). Não há campo de número.
const schema = z.object({
  customerName: z.string().min(1, 'Nome do cliente obrigatório'),
  // Opcional — quando informado, a comanda é vinculada a um Client existente
  // (ou um novo é criado) casando pelo telefone.
  customerPhone: z.string().optional(),
  notes: z.string().optional(),
})
type FormData = z.infer<typeof schema>

interface OrderFormProps {
  open: boolean
  onClose: () => void
  onSuccess: (order: BarOrder) => void
  order?: BarOrder
  onBack?: () => void
}

export function OrderForm({ open, onClose, onSuccess, order, onBack }: OrderFormProps) {
  const isEdit = !!order
  const { register, handleSubmit, reset, setValue, watch, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema),
  })

  const phoneReg = register('customerPhone')

  useEffect(() => {
    if (open) {
      reset(order
        ? { customerName: order.customerName, customerPhone: '', notes: order.notes ?? '' }
        : { customerName: '', customerPhone: '', notes: '' })
    }
  }, [open, order, reset])

  async function onSubmit(data: FormData) {
    try {
      let result: BarOrder
      if (isEdit) {
        result = await barApi.updateOrder(order.id, { customerName: data.customerName, notes: data.notes })
        toast.success('Comanda atualizada')
      } else {
        result = await barApi.createOrder({
          customerName: data.customerName,
          customerPhone: data.customerPhone || undefined,
          notes: data.notes,
        })
        toast.success(`Comanda #${result.number} aberta`)
      }
      onSuccess(result)
      onClose()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao salvar comanda')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? `Editar Comanda #${order.number}` : 'Nova Comanda'}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <div>
            {onBack && (
              <Button variant="ghost" onClick={onBack} type="button">
                <ArrowLeft size={15} /> Voltar
              </Button>
            )}
          </div>
          <div className="flex flex-wrap justify-end gap-2 ml-auto">
            <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>Cancelar</Button>
            <Button onClick={handleSubmit(onSubmit)} loading={isSubmitting}>
              {isEdit ? 'Salvar' : 'Abrir Comanda'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {!isEdit && (
          <p className="text-xs text-fg-muted">O número da comanda é gerado automaticamente ao abrir.</p>
        )}
        <ClientSearchInput
          label="Cliente *"
          value={watch('customerName') ?? ''}
          onChange={(name, _id) => setValue('customerName', name, { shouldValidate: true })}
          error={errors.customerName?.message}
        />
        {!isEdit && (
          <Input
            label="Telefone (opcional)"
            placeholder="(11) 99999-9999"
            inputMode="tel"
            {...phoneReg}
            onChange={(e) => setValue('customerPhone', formatPhone(e.target.value))}
          />
        )}
        <Textarea label="Observações" {...register('notes')} placeholder="Observações opcionais..." />
      </div>
    </Modal>
  )
}

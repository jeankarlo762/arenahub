import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Textarea } from '../../components/ui/Textarea'
import * as marketingApi from '../../api/marketing.api'
import type { Coupon } from '../../types/marketing'
import { errMsg } from '../../utils/apiError'
import { MoneyInput } from '../../components/ui/MoneyInput'

const optionalNumber = z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
  z.number().min(0, 'Não pode ser negativo').nullable().optional(),
)

const schema = z.object({
  code: z.string().min(3, 'Mínimo 3 caracteres').max(24, 'Máximo 24 caracteres')
    .regex(/^[A-Za-z0-9-]+$/, 'Use apenas letras, números e hífen'),
  description: z.string().max(200).optional(),
  discountPercent: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 0 : Number(v)),
    z.number().gt(0, 'Informe o desconto').max(100, 'Máximo 100%'),
  ),
  minAmount: optionalNumber,
  maxDiscount: optionalNumber,
  // <input type="date"> — convertido para ISO no envio (fim do dia escolhido).
  expiresAt: z.string().optional(),
  maxUses: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.number().int().positive('Deve ser maior que zero').nullable().optional(),
  ),
  active: z.boolean(),
})

type FormData = z.output<typeof schema>
type FormInput = z.input<typeof schema>

interface CouponFormProps {
  open: boolean
  coupon?: Coupon
  onClose: () => void
  onSuccess: () => void
}

export function CouponForm({ open, coupon, onClose, onSuccess }: CouponFormProps) {
  const isEdit = !!coupon
  const [code, setCode] = useState('')

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormInput, unknown, FormData>({ resolver: zodResolver(schema) })

  const active = watch('active')

  useEffect(() => {
    if (!open) return
    const initial = coupon
      ? {
          code: coupon.code,
          description: coupon.description ?? '',
          discountPercent: Number(coupon.discountPercent),
          minAmount: coupon.minAmount != null ? Number(coupon.minAmount) : null,
          maxDiscount: coupon.maxDiscount != null ? Number(coupon.maxDiscount) : null,
          expiresAt: coupon.expiresAt ? coupon.expiresAt.slice(0, 10) : '',
          maxUses: coupon.maxUses ?? null,
          active: coupon.active,
        }
      : {
          code: '', description: '', discountPercent: 10,
          minAmount: null, maxDiscount: null, expiresAt: '', maxUses: null, active: true,
        }
    reset(initial)
    setCode(initial.code)
  }, [open, coupon, reset])

  // O código é sempre em MAIÚSCULO — o cliente digita assim no link público.
  function handleCodeChange(value: string) {
    const upper = value.toUpperCase().replace(/\s+/g, '')
    setCode(upper)
    setValue('code', upper, { shouldValidate: true })
  }

  async function onSubmit(data: FormData) {
    const payload = {
      code: data.code.toUpperCase(),
      description: data.description?.trim() || null,
      discountPercent: data.discountPercent,
      minAmount: data.minAmount ?? null,
      maxDiscount: data.maxDiscount ?? null,
      // Expira no fim do dia escolhido.
      expiresAt: data.expiresAt ? new Date(`${data.expiresAt}T23:59:59`).toISOString() : null,
      maxUses: data.maxUses ?? null,
      active: data.active,
    }

    try {
      if (isEdit) {
        await marketingApi.updateCoupon(coupon.id, payload)
        toast.success('Cupom atualizado')
      } else {
        await marketingApi.createCoupon(payload)
        toast.success('Cupom criado')
      }
      onSuccess()
      onClose()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao salvar cupom')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? `Editar cupom — ${coupon?.code}` : 'Novo cupom'}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>Cancelar</Button>
          <Button onClick={handleSubmit(onSubmit)} loading={isSubmitting}>Salvar</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-fg">Código do cupom</label>
          <input
            value={code}
            onChange={(e) => handleCodeChange(e.target.value)}
            placeholder="VERAO10"
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-base font-mono font-bold tracking-widest uppercase text-fg focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
          />
          <p className="text-xs text-fg-muted">Sempre em maiúsculo, sem espaços.</p>
          {errors.code && <p className="text-xs text-tone-red-fg">{errors.code.message}</p>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Desconto (%)"
            type="number"
            min={1}
            max={100}
            step={1}
            error={errors.discountPercent?.message}
            {...register('discountPercent')}
          />
          <Input
            label="Expira em"
            type="date"
            error={errors.expiresAt?.message}
            {...register('expiresAt')}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <MoneyInput
            label="Valor mínimo"
            optional
            placeholder="Sem mínimo"
            error={errors.minAmount?.message}
            value={watch('minAmount') as number | null | undefined}
            onValueChange={(v) => setValue('minAmount', v, { shouldDirty: true })}
          />
          <MoneyInput
            label="Desconto máximo"
            optional
            placeholder="Sem teto"
            error={errors.maxDiscount?.message}
            value={watch('maxDiscount') as number | null | undefined}
            onValueChange={(v) => setValue('maxDiscount', v, { shouldDirty: true })}
          />
        </div>

        <Input
          label="Limite de usos"
          type="number"
          min={1}
          step={1}
          placeholder="Ilimitado"
          error={errors.maxUses?.message}
          {...register('maxUses')}
        />

        <Textarea label="Descrição (opcional)" placeholder="Ex.: campanha de verão" {...register('description')} />

        <label className="flex items-center gap-2 text-sm text-fg">
          <input type="checkbox" checked={!!active} {...register('active')} className="accent-orange-500" />
          Cupom ativo (aceito no link público)
        </label>

        {isEdit && (
          <p className="text-xs text-fg-muted">
            Usos até agora: {coupon?.usedCount ?? 0}
            {coupon?.maxUses != null ? ` de ${coupon.maxUses}` : ''}
          </p>
        )}
      </div>
    </Modal>
  )
}

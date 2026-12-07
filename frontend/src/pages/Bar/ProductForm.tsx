import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Textarea } from '../../components/ui/Textarea'
import type { BarProduct } from '../../types/bar'
import type { BarCategory } from '../../api/bar.api'
import * as barApi from '../../api/bar.api'
import { errMsg } from '../../utils/apiError'
import { ProductPhotoField, type PendingPhoto } from './ProductPhotoField'
import { MoneyInput } from '../../components/ui/MoneyInput'

const schema = z.object({
  name: z.string().min(1, 'Nome obrigatório'),
  category: z.string().optional(),
  costPrice: z.coerce.number<number>().min(0, 'Custo deve ser >= 0').default(0),
  price: z.coerce.number<number>().positive('Preço de venda deve ser maior que zero'),
  description: z.string().optional(),
  stockQuantity: z.string().optional().refine(
    (v) => !v || (/^\d+$/.test(v) && Number(v) >= 0),
    'Quantidade deve ser um número inteiro >= 0',
  ),
})

type FormData = z.output<typeof schema>
type FormInput = z.input<typeof schema>

interface ProductFormProps {
  open: boolean
  onClose: () => void
  onSuccess: () => void
  product?: BarProduct
  categories?: BarCategory[]
}

export function ProductForm({ open, onClose, onSuccess, product, categories = [] }: ProductFormProps) {
  const isEdit = !!product
  const { register, handleSubmit, reset, setValue, watch, formState: { errors, isSubmitting } } = useForm<FormInput, unknown, FormData>({
    resolver: zodResolver(schema),
  })
  const [pendingPhoto, setPendingPhoto] = useState<PendingPhoto | null>(null)
  const [savedPhoto, setSavedPhoto] = useState<{ id: string } | null>(null)

  useEffect(() => {
    if (open) {
      reset(product
        ? {
            name: product.name, category: product.category ?? '', price: product.price, costPrice: product.costPrice ?? 0,
            description: product.description ?? '', stockQuantity: product.stockQuantity != null ? String(product.stockQuantity) : '',
          }
        : { name: '', category: '', price: undefined as unknown as number, costPrice: 0, description: '', stockQuantity: '' })
      setPendingPhoto(null)
      setSavedPhoto(product?.photo ?? null)
    }
  }, [open, product, reset])

  async function onSubmit(data: FormData) {
    const stockQuantity = data.stockQuantity?.trim() ? Number(data.stockQuantity) : null
    try {
      if (isEdit) {
        await barApi.updateProduct(product.id, { ...data, stockQuantity })
        toast.success('Produto atualizado')
      } else {
        const created = await barApi.createProduct({ ...data, stockQuantity })
        if (pendingPhoto) {
          try {
            await barApi.setProductPhoto(created.id, { data: pendingPhoto.data, mimeType: pendingPhoto.mimeType })
          } catch {
            toast.error('Produto criado, mas a foto não pôde ser enviada')
          }
        }
        toast.success('Produto cadastrado')
      }
      onSuccess()
      onClose()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao salvar produto')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Editar Produto' : 'Novo Produto'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>Cancelar</Button>
          <Button onClick={handleSubmit(onSubmit)} loading={isSubmitting}>Salvar</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <ProductPhotoField
          productId={product?.id}
          photo={savedPhoto}
          pending={pendingPhoto}
          onPendingChange={setPendingPhoto}
          onPhotoChange={setSavedPhoto}
        />
        <Input label="Nome" error={errors.name?.message} {...register('name')} placeholder="ex: Refrigerante, Cerveja" />
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-fg">Categoria</label>
          <select
            {...register('category')}
            className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:border-primary-500 focus:ring-1 focus:ring-primary-500 outline-none bg-surface text-fg"
          >
            <option value="">Sem categoria</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.name}>{cat.name}</option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <MoneyInput
            label="Custo"
            error={errors.costPrice?.message}
            value={watch('costPrice')}
            onValueChange={(v) => setValue('costPrice', v ?? 0, { shouldDirty: true })}
          />
          <MoneyInput
            label="Preço de venda"
            optional
            error={errors.price?.message}
            value={watch('price')}
            onValueChange={(v) => setValue('price', (v ?? undefined) as unknown as number, { shouldDirty: true, shouldValidate: !!errors.price })}
          />
        </div>
        <Input
          label="Quantidade em estoque (opcional)"
          type="number"
          min="0"
          step="1"
          placeholder="Deixe em branco para não controlar estoque"
          error={errors.stockQuantity?.message}
          {...register('stockQuantity')}
        />
        <Textarea label="Descrição" {...register('description')} />
      </div>
    </Modal>
  )
}

import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Textarea } from '../../components/ui/Textarea'
import type { Court } from '../../types/court'
import * as courtsApi from '../../api/courts.api'
import { CourtPhotosField, type PendingPhoto } from './CourtPhotosField'

const schema = z.object({
  name: z.string().min(1, 'Nome obrigatório'),
  type: z.string().min(1, 'Tipo obrigatório'),
  capacity: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.number().int().positive('Deve ser maior que zero').nullable().optional(),
  ),
  pricePerSlot: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 0 : Number(v)),
    z.number().min(0, 'Valor não pode ser negativo'),
  ),
  slotMinutes: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 60 : Number(v)),
    z.number().int().positive('Deve ser maior que zero'),
  ),
  slotInterval: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.number().int().positive('Deve ser maior que zero').nullable(),
  ),
  description: z.string().optional(),
})

type FormData = z.infer<typeof schema>

interface CourtFormProps {
  open: boolean
  onClose: () => void
  onSuccess: () => void
  court?: Court
}

export function CourtForm({ open, onClose, onSuccess, court }: CourtFormProps) {
  const isEdit = !!court

  // Fotos escolhidas antes da quadra existir — enviadas logo após criá-la.
  const [pendingPhotos, setPendingPhotos] = useState<PendingPhoto[]>([])

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) })

  useEffect(() => {
    if (open) {
      setPendingPhotos([])
      reset(
        court
          ? {
              name: court.name,
              type: court.type,
              capacity: court.capacity ?? undefined,
              pricePerSlot: Number(court.pricePerSlot),
              slotMinutes: court.slotMinutes,
              slotInterval: court.slotInterval ?? null,
              description: court.description ?? '',
            }
          : { name: '', type: '', capacity: undefined, pricePerSlot: 0, slotMinutes: 60, slotInterval: null, description: '' },
      )
    }
  }, [open, court, reset])

  async function onSubmit(data: FormData) {
    try {
      if (isEdit) {
        await courtsApi.updateCourt(court.id, data)
        toast.success('Quadra atualizada')
      } else {
        const created = await courtsApi.createCourt(data)
        // Fotos escolhidas durante a criação só podem subir depois que a
        // quadra existe — a falha de uma foto não desfaz a quadra criada.
        let failed = 0
        for (const photo of pendingPhotos) {
          try {
            await courtsApi.uploadCourtPhoto(created.id, { data: photo.data, mimeType: photo.mimeType })
          } catch {
            failed++
          }
        }
        toast.success('Quadra criada')
        if (failed > 0) toast.error(`${failed} foto(s) não puderam ser enviadas`)
      }
      onSuccess()
      onClose()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
      toast.error(msg ?? 'Erro ao salvar quadra')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Editar Quadra' : 'Nova Quadra'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>Cancelar</Button>
          <Button onClick={handleSubmit(onSubmit)} loading={isSubmitting}>Salvar</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Input label="Nome" error={errors.name?.message} {...register('name')} />
        <Input
          label="Tipo"
          placeholder="ex: Futebol Society, Beach Tennis"
          error={errors.type?.message}
          {...register('type')}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Valor do Jogo (R$)</label>
            <input
              type="number"
              min={0}
              step={0.01}
              className="w-full rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 dark:focus:ring-orange-800 outline-none bg-white dark:bg-gray-800 dark:text-gray-100"
              {...register('pricePerSlot')}
            />
            {errors.pricePerSlot && <p className="text-xs text-red-500 dark:text-red-400 mt-1">{errors.pricePerSlot.message}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Duração do Jogo (min)</label>
            <input
              type="number"
              min={15}
              step={15}
              className="w-full rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 dark:focus:ring-orange-800 outline-none bg-white dark:bg-gray-800 dark:text-gray-100"
              {...register('slotMinutes')}
            />
            {errors.slotMinutes && <p className="text-xs text-red-500 dark:text-red-400 mt-1">{errors.slotMinutes.message}</p>}
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Intervalo entre horários (min)</label>
          <input
            type="number"
            min={5}
            step={5}
            placeholder="Padrão: igual à duração"
            className="w-full rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 dark:focus:ring-orange-800 outline-none bg-white dark:bg-gray-800 dark:text-gray-100"
            {...register('slotInterval')}
          />
          {errors.slotInterval && <p className="text-xs text-red-500 dark:text-red-400 mt-1">{errors.slotInterval.message}</p>}
          <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
            Ex.: duração 60min + intervalo 30min mostra horários de 30 em 30 (09:00, 09:30...), cada um ocupando 1h.
          </p>
        </div>
        <Input
          label="Capacidade (pessoas)"
          type="number"
          placeholder="Sem limite"
          error={errors.capacity?.message}
          {...register('capacity')}
        />
        <Textarea label="Descrição" {...register('description')} />
        <CourtPhotosField courtId={court?.id} pending={pendingPhotos} onPendingChange={setPendingPhotos} />
      </div>
    </Modal>
  )
}

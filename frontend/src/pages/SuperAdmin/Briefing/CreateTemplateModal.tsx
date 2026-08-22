import { useEffect } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { Modal } from '../../../components/ui/Modal'
import { Button } from '../../../components/ui/Button'
import { Input } from '../../../components/ui/Input'
import { Select } from '../../../components/ui/Select'
import { BriefingTemplateType, CreateBriefingTemplateInput } from '../../../api/briefing.api'
import { errMsg } from '../../../utils/apiError'

const schema = z.object({
  name: z.string().min(1, 'Nome obrigatório'),
  type: z.enum(['CADASTRO', 'TECNICO']),
})
type FormData = z.infer<typeof schema>

const TYPE_OPTIONS = [
  { value: 'CADASTRO', label: 'Cadastro' },
  { value: 'TECNICO', label: 'Técnico' },
]

export function CreateTemplateModal({ open, defaultType, onClose, onSubmit }: {
  open: boolean
  defaultType: BriefingTemplateType
  onClose: () => void
  onSubmit: (data: CreateBriefingTemplateInput) => Promise<void>
}) {
  const form = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', type: defaultType },
  })

  useEffect(() => {
    if (open) form.reset({ name: '', type: defaultType })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultType])

  async function submit(data: FormData) {
    try {
      await onSubmit(data)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao criar template')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Novo template de briefing"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={form.formState.isSubmitting}>Cancelar</Button>
          <Button onClick={form.handleSubmit(submit)} loading={form.formState.isSubmitting}>Criar</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Input label="Nome do template" placeholder="Ex: Briefing de cadastro — v2" {...form.register('name')} error={form.formState.errors.name?.message} />
        <Controller
          control={form.control}
          name="type"
          render={({ field }) => (
            <Select label="Tipo" options={TYPE_OPTIONS} value={field.value} onChange={(e) => field.onChange(e.target.value)} />
          )}
        />
        <p className="text-xs text-gray-500 dark:text-gray-400">
          O template nasce inativo — monte os campos e depois clique em "Ativar" para publicá-lo.
        </p>
      </div>
    </Modal>
  )
}

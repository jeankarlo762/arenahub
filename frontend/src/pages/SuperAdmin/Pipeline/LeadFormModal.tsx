import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Modal } from '../../../components/ui/Modal'
import { Button } from '../../../components/ui/Button'
import { Input } from '../../../components/ui/Input'
import { Textarea } from '../../../components/ui/Textarea'
import { PipelineLead } from '../../../types/pipeline'

const schema = z.object({
  arenaName: z.string().min(1, 'Nome da arena obrigatório'),
  contactName: z.string().min(1, 'Nome do contato obrigatório'),
  email: z.string().email('Email inválido'),
  phone: z.string().min(1, 'Telefone obrigatório'),
  document: z.string().optional(),
  address: z.string().optional(),
  mrrValue: z.coerce.number().min(0),
  setupFee: z.coerce.number().min(0),
  notes: z.string().optional(),
})
type FormData = z.infer<typeof schema>

export function LeadFormModal({ open, lead, onClose, onSubmit }: {
  open: boolean
  lead: PipelineLead | null
  onClose: () => void
  onSubmit: (data: FormData) => Promise<void>
}) {
  const form = useForm<FormData>({ resolver: zodResolver(schema), defaultValues: { mrrValue: 0, setupFee: 0 } })

  useEffect(() => {
    if (!open) return
    form.reset(lead ? {
      arenaName: lead.arenaName,
      contactName: lead.contactName,
      email: lead.email,
      phone: lead.phone,
      document: lead.document ?? '',
      address: lead.address ?? '',
      mrrValue: Number(lead.mrrValue),
      setupFee: Number(lead.setupFee),
      notes: lead.notes ?? '',
    } : { arenaName: '', contactName: '', email: '', phone: '', document: '', address: '', mrrValue: 0, setupFee: 0, notes: '' })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lead])

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={lead ? 'Editar lead' : 'Novo lead — Cadastro'}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button onClick={form.handleSubmit(onSubmit)} loading={form.formState.isSubmitting}>Salvar</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Input label="Nome da arena" {...form.register('arenaName')} error={form.formState.errors.arenaName?.message} />
        <Input label="Nome do contato" {...form.register('contactName')} error={form.formState.errors.contactName?.message} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Email" type="email" {...form.register('email')} error={form.formState.errors.email?.message} />
          <Input label="Telefone" {...form.register('phone')} error={form.formState.errors.phone?.message} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label="CPF/CNPJ" {...form.register('document')} />
          <Input label="Endereço" {...form.register('address')} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Mensalidade (MRR)" type="number" step="0.01" {...form.register('mrrValue')} error={form.formState.errors.mrrValue?.message} />
          <Input label="Taxa de setup" type="number" step="0.01" {...form.register('setupFee')} error={form.formState.errors.setupFee?.message} />
        </div>
        <Textarea label="Notas" {...form.register('notes')} />
      </div>
    </Modal>
  )
}

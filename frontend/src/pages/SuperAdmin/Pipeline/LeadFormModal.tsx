import { useEffect, useState } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Loader2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { Modal } from '../../../components/ui/Modal'
import { Button } from '../../../components/ui/Button'
import { Input } from '../../../components/ui/Input'
import { Textarea } from '../../../components/ui/Textarea'
import { PipelineLead } from '../../../types/pipeline'
import {
  formatPhone, formatCPFCNPJ, isValidCPFOrCNPJ, formatCEP, fetchAddressByCEP,
  formatBRLInput, parseBRLInput,
} from '../../../utils/format'
import { errMsg, getFieldErrors } from '../../../utils/apiError'

const schema = z.object({
  arenaName: z.string().min(1, 'Nome da arena obrigatório'),
  contactName: z.string().min(1, 'Nome do contato obrigatório'),
  email: z.string().email('Email inválido'),
  phone: z.string().min(1, 'Telefone obrigatório'),
  document: z.string().optional().refine((v) => !v || isValidCPFOrCNPJ(v), 'CPF/CNPJ inválido'),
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
  const form = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { arenaName: '', contactName: '', email: '', phone: '', document: '', address: '', mrrValue: 0, setupFee: 0, notes: '' },
  })
  const [cep, setCep] = useState('')
  const [cepLoading, setCepLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    setCep('')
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

  async function submit(data: FormData) {
    try {
      await onSubmit(data)
    } catch (err) {
      const fieldErrors = getFieldErrors(err)
      if (fieldErrors) {
        for (const [field, message] of Object.entries(fieldErrors)) {
          if (field in schema.shape) form.setError(field as keyof FormData, { message })
        }
        toast.error('Corrija os campos destacados')
      } else {
        toast.error(errMsg(err) ?? 'Erro ao salvar lead')
      }
    }
  }

  async function handleCepChange(value: string) {
    const masked = formatCEP(value)
    setCep(masked)
    const digits = masked.replace(/\D/g, '')
    if (digits.length !== 8) return
    setCepLoading(true)
    try {
      const result = await fetchAddressByCEP(digits)
      if (result) {
        form.setValue('address', `${result.logradouro}, — ${result.bairro}, ${result.localidade}/${result.uf}, ${masked}`, { shouldValidate: true })
      }
    } finally {
      setCepLoading(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={lead ? 'Editar lead' : 'Novo lead — Cadastro'}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button onClick={form.handleSubmit(submit)} loading={form.formState.isSubmitting}>Salvar</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Input label="Nome da arena" {...form.register('arenaName')} error={form.formState.errors.arenaName?.message} />
        <Input label="Nome do contato" {...form.register('contactName')} error={form.formState.errors.contactName?.message} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Email" type="email" {...form.register('email')} error={form.formState.errors.email?.message} />
          <Controller
            control={form.control}
            name="phone"
            render={({ field }) => (
              <Input
                label="Telefone" placeholder="(11) 99999-9999"
                value={field.value} onChange={(e) => field.onChange(formatPhone(e.target.value))}
                error={form.formState.errors.phone?.message}
              />
            )}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Controller
            control={form.control}
            name="document"
            render={({ field }) => (
              <Input
                label="CPF/CNPJ" placeholder="000.000.000-00"
                value={field.value ?? ''} onChange={(e) => field.onChange(formatCPFCNPJ(e.target.value))}
                error={form.formState.errors.document?.message}
              />
            )}
          />
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">CEP</label>
            <div className="relative">
              <input
                value={cep}
                onChange={(e) => handleCepChange(e.target.value)}
                placeholder="00000-000"
                className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-2 text-base text-gray-900 dark:text-gray-100 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-400"
              />
              {cepLoading && <Loader2 size={15} className="animate-spin absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />}
            </div>
          </div>
        </div>
        <Input label="Endereço" placeholder="Preenchido automaticamente pelo CEP (editável)" {...form.register('address')} />
        <div className="grid grid-cols-2 gap-3">
          <Controller
            control={form.control}
            name="mrrValue"
            render={({ field }) => (
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Mensalidade (MRR)</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">R$</span>
                  <input
                    inputMode="numeric"
                    value={formatBRLInput(field.value)}
                    onChange={(e) => field.onChange(parseBRLInput(e.target.value))}
                    className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 pl-9 pr-3 py-2 text-sm text-gray-900 dark:text-gray-100 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-400"
                  />
                </div>
                {form.formState.errors.mrrValue && <p className="text-xs text-red-600">{form.formState.errors.mrrValue.message}</p>}
              </div>
            )}
          />
          <Controller
            control={form.control}
            name="setupFee"
            render={({ field }) => (
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Taxa de implantação</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">R$</span>
                  <input
                    inputMode="numeric"
                    value={formatBRLInput(field.value)}
                    onChange={(e) => field.onChange(parseBRLInput(e.target.value))}
                    className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 pl-9 pr-3 py-2 text-sm text-gray-900 dark:text-gray-100 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-400"
                  />
                </div>
                {form.formState.errors.setupFee && <p className="text-xs text-red-600">{form.formState.errors.setupFee.message}</p>}
              </div>
            )}
          />
        </div>
        <Textarea label="Notas" {...form.register('notes')} />
      </div>
    </Modal>
  )
}

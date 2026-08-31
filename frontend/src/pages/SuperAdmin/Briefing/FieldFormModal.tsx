import { useEffect, useState } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { Modal } from '../../../components/ui/Modal'
import { Button } from '../../../components/ui/Button'
import { Input } from '../../../components/ui/Input'
import { Textarea } from '../../../components/ui/Textarea'
import { Select } from '../../../components/ui/Select'
import {
  BriefingField, BriefingFieldType, BriefingTemplateType, CreateBriefingFieldInput, parseFieldOptions,
} from '../../../api/briefing.api'
import { errMsg } from '../../../utils/apiError'

export const GENERIC_FIELD_TYPES: BriefingFieldType[] = ['TEXT', 'TEXTAREA', 'NUMBER', 'SELECT', 'MULTISELECT', 'BOOLEAN', 'DATE']
export const TECNICO_FIELD_TYPES: BriefingFieldType[] = [
  'COURTS_LIST', 'BUSINESS_HOURS', 'PAYMENT_FEES', 'BAR_PRODUCTS',
  'USERS', 'TIME_PERIODS', 'COUPONS', 'BAR_CATEGORIES',
]
export const CADASTRO_FIELD_TYPES: BriefingFieldType[] = ['BUSINESS_INFO']
export const SPECIAL_FIELD_TYPES: BriefingFieldType[] = [...TECNICO_FIELD_TYPES, ...CADASTRO_FIELD_TYPES]

export const FIELD_TYPE_LABELS: Record<BriefingFieldType, string> = {
  TEXT: 'Texto curto',
  TEXTAREA: 'Texto longo',
  NUMBER: 'Número',
  SELECT: 'Seleção única',
  MULTISELECT: 'Seleção múltipla',
  BOOLEAN: 'Sim / Não',
  DATE: 'Data',
  COURTS_LIST: 'Bloco de quadras (estruturado)',
  BUSINESS_HOURS: 'Bloco de horário de funcionamento (estruturado)',
  PAYMENT_FEES: 'Bloco de taxas de pagamento (estruturado)',
  BAR_PRODUCTS: 'Bloco de produtos do bar (estruturado)',
  USERS: 'Bloco de usuários e cargos (estruturado)',
  TIME_PERIODS: 'Bloco de faixas de horário (estruturado)',
  COUPONS: 'Bloco de cupons (estruturado)',
  BAR_CATEGORIES: 'Bloco de categorias do PDV (estruturado)',
  BUSINESS_INFO: 'Bloco de dados empresariais e contato (estruturado)',
}

const CHOICE_TYPES = new Set<BriefingFieldType>(['SELECT', 'MULTISELECT'])

const schema = z.object({
  label: z.string().min(1, 'Label obrigatório'),
  helpText: z.string().optional(),
  fieldType: z.string().min(1, 'Selecione um tipo'),
  optionsText: z.string().optional(),
  required: z.boolean(),
}).refine((d) => {
  if (!CHOICE_TYPES.has(d.fieldType as BriefingFieldType)) return true
  return (d.optionsText ?? '').split('\n').map((l) => l.trim()).filter(Boolean).length > 0
}, { message: 'Informe ao menos uma opção (uma por linha)', path: ['optionsText'] })

type FormData = z.infer<typeof schema>

export function FieldFormModal({ open, field, templateType, onClose, onSubmit }: {
  open: boolean
  field: BriefingField | null
  templateType: BriefingTemplateType
  onClose: () => void
  onSubmit: (data: CreateBriefingFieldInput) => Promise<void>
}) {
  const form = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { label: '', helpText: '', fieldType: 'TEXT', optionsText: '', required: false },
  })
  const [submitting, setSubmitting] = useState(false)
  const fieldType = form.watch('fieldType') as BriefingFieldType

  useEffect(() => {
    if (!open) return
    if (field) {
      form.reset({
        label: field.label,
        helpText: field.helpText ?? '',
        fieldType: field.fieldType,
        optionsText: parseFieldOptions(field).join('\n'),
        required: field.required,
      })
    } else {
      form.reset({ label: '', helpText: '', fieldType: 'TEXT', optionsText: '', required: false })
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, field])

  async function submit(data: FormData) {
    setSubmitting(true)
    try {
      const needsOptions = CHOICE_TYPES.has(data.fieldType as BriefingFieldType)
      await onSubmit({
        label: data.label,
        helpText: data.helpText?.trim() || undefined,
        fieldType: data.fieldType as BriefingFieldType,
        options: needsOptions ? data.optionsText!.split('\n').map((l) => l.trim()).filter(Boolean) : undefined,
        required: data.required,
      })
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao salvar campo')
    } finally {
      setSubmitting(false)
    }
  }

  const specialForTemplate = templateType === 'TECNICO' ? TECNICO_FIELD_TYPES : CADASTRO_FIELD_TYPES
  const typeOptions = [
    ...GENERIC_FIELD_TYPES.map((t) => ({ value: t, label: FIELD_TYPE_LABELS[t] })),
    ...specialForTemplate.map((t) => ({ value: t, label: FIELD_TYPE_LABELS[t] })),
  ]

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={field ? 'Editar campo' : 'Adicionar campo'}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>Cancelar</Button>
          <Button onClick={form.handleSubmit(submit)} loading={submitting}>Salvar</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Input label="Label do campo" placeholder="Ex: Nome do responsável técnico" {...form.register('label')} error={form.formState.errors.label?.message} />
        <Textarea label="Texto de ajuda (opcional)" placeholder="Explicação extra exibida abaixo do campo" {...form.register('helpText')} />

        <Controller
          control={form.control}
          name="fieldType"
          render={({ field: f }) => (
            <Select
              label="Tipo do campo"
              options={typeOptions}
              value={f.value}
              onChange={(e) => f.onChange(e.target.value)}
            />
          )}
        />

        {specialForTemplate.includes(fieldType) && (
          <p className="text-xs text-gray-500 dark:text-gray-400 -mt-2 bg-orange-50 dark:bg-orange-900/10 border border-orange-200 dark:border-orange-900/30 rounded-lg p-2.5">
            {fieldType === 'BUSINESS_INFO'
              ? 'Esse é um bloco estruturado: ao responder, os dados preenchidos atualizam o cadastro do lead diretamente (usados pelo botão "Criar tenant").'
              : 'Esse é um bloco estruturado: o lead preenche uma lista de itens (não texto livre) que alimenta diretamente o provisionamento da arena.'}
          </p>
        )}

        {CHOICE_TYPES.has(fieldType) && (
          <Textarea
            label="Opções (uma por linha)"
            placeholder={'Opção 1\nOpção 2\nOpção 3'}
            rows={4}
            {...form.register('optionsText')}
            error={form.formState.errors.optionsText?.message}
          />
        )}

        <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 cursor-pointer select-none">
          <input type="checkbox" className="w-4 h-4 rounded accent-orange-500" {...form.register('required')} />
          Campo obrigatório
        </label>
      </div>
    </Modal>
  )
}

import { z } from 'zod'
import { createCourtSchema, scheduleItemSchema } from './court.schema'
import { createProductSchema } from './bar.schema'
import { PAYMENT_METHODS } from '../services/settings.service'

export const BRIEFING_TEMPLATE_TYPES = ['CADASTRO', 'TECNICO'] as const
export const templateTypeSchema = z.enum(BRIEFING_TEMPLATE_TYPES)

// Campos genéricos (texto livre) + 4 tipos especiais, válidos só em templates
// type="TECNICO", que viram um bloco estruturado em vez de texto livre porque
// alimentam o provisionamento real do tenant (ver briefing.service.ts).
export const GENERIC_FIELD_TYPES = [
  'TEXT', 'TEXTAREA', 'NUMBER', 'SELECT', 'MULTISELECT', 'BOOLEAN', 'DATE',
] as const
export const SPECIAL_FIELD_TYPES = [
  'COURTS_LIST', 'BUSINESS_HOURS', 'PAYMENT_FEES', 'BAR_PRODUCTS',
] as const
export const FIELD_TYPES = [...GENERIC_FIELD_TYPES, ...SPECIAL_FIELD_TYPES] as const

export const fieldTypeSchema = z.enum(FIELD_TYPES)

const NEEDS_OPTIONS = new Set<string>(['SELECT', 'MULTISELECT'])

export const createFieldSchema = z.object({
  label: z.string().min(1, 'Label obrigatório'),
  helpText: z.string().optional(),
  fieldType: fieldTypeSchema,
  options: z.array(z.string().min(1)).optional(),
  required: z.boolean().default(false),
}).refine((d) => !NEEDS_OPTIONS.has(d.fieldType) || (Array.isArray(d.options) && d.options.length > 0), {
  message: 'Informe as opções para campos do tipo seleção',
  path: ['options'],
})

// Parcial — usado no PATCH. A validação cruzada "SELECT/MULTISELECT precisa
// de options" é refeita no service (aqui o payload pode chegar sem
// `fieldType`, então não dá pra checar isoladamente no schema).
export const updateFieldSchema = z.object({
  label: z.string().min(1).optional(),
  helpText: z.string().optional(),
  fieldType: fieldTypeSchema.optional(),
  options: z.array(z.string().min(1)).optional(),
  required: z.boolean().optional(),
})

export const createTemplateSchema = z.object({
  type: templateTypeSchema,
  name: z.string().min(1, 'Nome obrigatório'),
})

export const setTemplateActiveSchema = z.object({
  active: z.boolean(),
})

export const reorderFieldsSchema = z.object({
  fieldIds: z.array(z.string().min(1)).min(1),
})

// Resposta do lead: objeto livre { [fieldId]: valor } — cada valor é
// validado campo a campo pelo service contra o fieldType/required do
// template ativo (não dá pra expressar isso estaticamente aqui).
export const submitBriefingSchema = z.record(z.string(), z.unknown())

// type=cadastro|tecnico na URL pública -> 'CADASTRO'|'TECNICO'
export const briefingTypeParamSchema = z.enum(['cadastro', 'tecnico']).transform(
  (v) => v.toUpperCase() as 'CADASTRO' | 'TECNICO',
)

// ---------- Shapes dos 4 tipos especiais ----------
// Espelham EXATAMENTE ProvisionCourtInput/ProvisionBusinessHour/ProvisionFee/
// ProvisionBarProduct (frontend/src/types/pipeline.ts) reaproveitando os
// mesmos schemas já usados pelo provisionamento (pipeline.schema.ts).
export const courtsListValueSchema = z.array(createCourtSchema)
export const businessHoursValueSchema = z.array(scheduleItemSchema).length(7, 'Informe os 7 dias da semana')
export const paymentFeesValueSchema = z.array(z.object({
  method: z.enum(PAYMENT_METHODS),
  feePercent: z.number().min(0).max(100),
}))
export const barProductsValueSchema = z.array(createProductSchema)

export type CreateTemplateInput = z.infer<typeof createTemplateSchema>
export type CreateFieldInput = z.infer<typeof createFieldSchema>
export type UpdateFieldInput = z.infer<typeof updateFieldSchema>
export type SubmitBriefingInput = z.infer<typeof submitBriefingSchema>
export type BriefingTemplateType = z.infer<typeof templateTypeSchema>
export type BriefingFieldType = z.infer<typeof fieldTypeSchema>

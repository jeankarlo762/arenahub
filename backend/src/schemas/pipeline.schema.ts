import { z } from 'zod'
import { createCourtSchema, scheduleItemSchema } from './court.schema'
import { createProductSchema } from './bar.schema'
import { PAYMENT_METHODS } from '../services/settings.service'

export const PIPELINE_STAGES = [
  'CADASTRO',
  'CONTRATO',
  'CONFIGURACAO',
  'PRONTO',
  'ENTREGA',
  'ENTREGA_RECENTE',
  'ATIVO',
] as const

export const pipelineStageSchema = z.enum(PIPELINE_STAGES)

export const createLeadSchema = z.object({
  arenaName: z.string().min(1, 'Nome da arena obrigatório'),
  contactName: z.string().min(1, 'Nome do contato obrigatório'),
  email: z.string().email('Email inválido'),
  phone: z.string().min(1, 'Telefone obrigatório'),
  document: z.string().optional(),
  address: z.string().optional(),
  mrrValue: z.coerce.number().min(0).default(0),
  setupFee: z.coerce.number().min(0).default(0),
  notes: z.string().optional(),
})

export const updateLeadSchema = createLeadSchema.partial()

export const stageChangeSchema = z.object({
  stage: pipelineStageSchema,
})

export const scheduleDeliverySchema = z.object({
  scheduledDeliveryAt: z.coerce.date(),
})

export const followUpSchema = z.object({
  milestone: z.union([z.literal(3), z.literal(7), z.literal(10), z.literal(15)]),
  done: z.boolean(),
})

export const importedClientSchema = z.object({
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  phone: z.string().optional(),
})

export const provisionSchema = z.object({
  adminName: z.string().min(1, 'Nome do admin obrigatório'),
  adminEmail: z.string().email('Email do admin inválido'),
  adminPassword: z.string().min(6, 'Senha mínima 6 caracteres'),
  courts: z.array(createCourtSchema).min(1, 'Cadastre ao menos uma quadra'),
  businessHours: z.array(scheduleItemSchema).length(7, 'Informe os 7 dias da semana'),
  paymentFees: z.array(z.object({
    method: z.enum(PAYMENT_METHODS),
    feePercent: z.number().min(0).max(100),
  })),
  barCategories: z.array(z.string().min(1)).default([]),
  barProducts: z.array(createProductSchema).default([]),
  clients: z.array(importedClientSchema).default([]),
})

export type CreateLeadInput = z.infer<typeof createLeadSchema>
export type UpdateLeadInput = z.infer<typeof updateLeadSchema>
export type ProvisionInput = z.infer<typeof provisionSchema>
export type PipelineStage = z.infer<typeof pipelineStageSchema>

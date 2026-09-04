import { z } from 'zod'
import { createCourtSchema, scheduleItemSchema } from './court.schema'
import { createProductSchema } from './bar.schema'
import { timePeriodSchema } from './time-period.schema'
import { createCouponSchema } from './marketing.schema'
import { PAYMENT_METHODS } from '../services/settings.service'

export const provisionUserSchema = z.object({
  name: z.string().min(1, 'Nome obrigatório'),
  email: z.string().email('Email inválido'),
  password: z.string().min(6, 'Senha mínima 6 caracteres'),
  role: z.enum(['ADMIN', 'OPERATOR']),
})

export const PIPELINE_STAGES = [
  'CADASTRO',
  'CONTRATO',
  'FICHA_TECNICA',
  'CONFIGURACAO',
  'VALIDACAO',
  'PRONTO_ENTREGA',
  'ENTREGA_RECENTE',
] as const

export const pipelineStageSchema = z.enum(PIPELINE_STAGES)

export const createLeadSchema = z.object({
  arenaName: z.string().min(1, 'Nome da arena obrigatório'),
  contactName: z.string().min(1, 'Nome do contato obrigatório'),
  email: z.string().email('Email inválido'),
  phone: z.string().min(1, 'Telefone obrigatório'),
  document: z.string().optional().refine((v) => {
    if (!v) return true
    const digits = v.replace(/\D/g, '')
    return digits.length === 11 || digits.length === 14
  }, 'CPF/CNPJ deve ter 11 (CPF) ou 14 (CNPJ) dígitos'),
  address: z.string().optional(),
  mrrValue: z.coerce.number().min(0).default(0),
  setupFee: z.coerce.number().min(0).default(0),
  notes: z.string().optional(),
})

export const updateLeadSchema = createLeadSchema.partial()

// Aceita tanto as 7 etapas fixas quanto chaves de etapas customizadas
// (CUSTOM_...) — a validação de que a chave realmente existe é feita no
// service (não dá pra expressar "existe na tabela" num enum estático do Zod).
export const stageChangeSchema = z.object({
  stage: z.string().min(1),
})

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/

export const createStageConfigSchema = z.object({
  label: z.string().min(1, 'Nome da etapa obrigatório').max(40),
  color: z.string().regex(HEX_COLOR, 'Cor inválida').default('#ef4444'),
})

export const updateStageColorSchema = z.object({
  color: z.string().regex(HEX_COLOR, 'Cor inválida'),
})

export const reorderStageConfigSchema = z.object({
  stageKeys: z.array(z.string()).min(1),
})

export const scheduleDeliverySchema = z.object({
  scheduledDeliveryAt: z.coerce.date(),
  deliveryMeetLink: z.string().url('Link inválido').optional(),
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
  // Opcionais — toda arena já ganha um login de suporte padrão da MK
  // automaticamente (ver tenant.service.ts). Só preencha se quiser também
  // criar um admin específico do cliente já na hora do provisionamento.
  adminName: z.string().min(1, 'Nome do admin obrigatório').optional(),
  adminEmail: z.string().email('Email do admin inválido').optional(),
  adminPassword: z.string().min(6, 'Senha mínima 6 caracteres').optional(),
  courts: z.array(createCourtSchema).min(1, 'Cadastre ao menos uma quadra'),
  businessHours: z.array(scheduleItemSchema).length(7, 'Informe os 7 dias da semana'),
  paymentFees: z.array(z.object({
    method: z.enum(PAYMENT_METHODS),
    feePercent: z.number().min(0).max(100),
  })),
  barCategories: z.array(z.string().min(1)).default([]),
  barProducts: z.array(createProductSchema).default([]),
  clients: z.array(importedClientSchema).default([]),
  // Usuários extras (além do admin principal), faixas de horário e cupons —
  // opcionais, normalmente vêm pré-preenchidos do briefing técnico do lead.
  additionalUsers: z.array(provisionUserSchema).default([]),
  timePeriods: z.array(timePeriodSchema).default([]),
  coupons: z.array(createCouponSchema).default([]),
  // Slug do link público desejado (opcional) — vem normalmente da ficha
  // técnica (campo PUBLIC_SLUG); a colisão de slug é tratada como erro 400
  // amigável em provisionTenant.
  bookingSlug: z.string().optional(),
})

export type CreateLeadInput = z.infer<typeof createLeadSchema>
export type UpdateLeadInput = z.infer<typeof updateLeadSchema>
export type ProvisionInput = z.infer<typeof provisionSchema>
export type PipelineStage = z.infer<typeof pipelineStageSchema>

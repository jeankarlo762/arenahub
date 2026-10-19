import { z } from 'zod'
import { createCourtSchema, dayHoursSchema } from './court.schema'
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
  businessHours: z.array(dayHoursSchema).length(7, 'Informe os 7 dias da semana'),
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

export type ProvisionInput = z.infer<typeof provisionSchema>

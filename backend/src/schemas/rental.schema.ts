import { z } from 'zod'
import { paginationParamsSchema } from '../utils/pagination'

export const rentalSlotSchema = z.object({
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM'),
  price: z.number().min(0, 'Valor deve ser >= 0').default(0),
}).refine((d) => d.startTime < d.endTime, {
  message: 'Horário de início deve ser anterior ao término',
  path: ['endTime'],
})

export const rentalPlanEnum = z.enum(['1M', '3M', '6M', '12M', 'CUSTOM'])
export const paymentMethodEnum = z.enum(['CASH', 'PIX', 'CREDIT_CARD', 'DEBIT_CARD', 'TRANSFER'])

export const createRentalSchema = z.object({
  courtId: z.string().optional(),
  clientId: z.string().optional(),
  clientName: z.string().min(1, 'Nome do cliente obrigatório'),
  clientPhone: z.string().optional(),
  weekdays: z.array(z.number().int().min(0).max(6)).min(1, 'Selecione ao menos um dia'),
  slots: z.array(rentalSlotSchema).min(1, 'Selecione ao menos um horário'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato YYYY-MM-DD'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  plan: rentalPlanEnum.optional(),
  paymentMethod: paymentMethodEnum.optional(),
  paymentDay: z.number().int().min(1).max(31).optional().nullable(),
  paymentFrequency: z.enum(['DAILY', 'MONTHLY']).optional().default('MONTHLY'),
  notes: z.string().optional(),
})

export const updateRentalSchema = createRentalSchema.partial().extend({
  active: z.boolean().optional(),
})

export const rentalFiltersSchema = z.object({
  courtId: z.string().optional(),
  clientId: z.string().optional(),
  active: z.enum(['true', 'false']).optional(),
  date: z.string().optional(),
}).merge(paginationParamsSchema)

export const updateRentalPaymentSchema = z.object({
  paid: z.boolean(),
})

export const rentalReportQuerySchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato YYYY-MM-DD').optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato YYYY-MM-DD').optional(),
})

// Cadastro de mensalista pelo link público — forma de pagamento restrita ao
// que o Asaas cobra online (nada de "dinheiro"/"transferência" aqui). Preço
// de cada horário NUNCA vem do cliente (ver rental.service.ts
// createPublicRental) — sempre o valor atual da quadra, por segurança.
export const publicBillingTypeEnum = z.enum(['BOLETO', 'PIX', 'CREDIT_CARD'])

export const publicRentalSlotSchema = z.object({
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM'),
}).refine((d) => d.startTime < d.endTime, {
  message: 'Horário de início deve ser anterior ao término',
  path: ['endTime'],
})

export const publicRentalSchema = z.object({
  courtId: z.string().min(1, 'Selecione uma quadra'),
  clientName: z.string().min(1, 'Nome obrigatório').max(120),
  clientPhone: z.string().min(1, 'Telefone obrigatório').max(30),
  contactName2: z.string().max(120).optional(),
  clientPhone2: z.string().max(30).optional(),
  email: z.string().email('E-mail inválido').optional(),
  cpfCnpj: z.string().optional(),
  weekdays: z.array(z.number().int().min(0).max(6)).min(1, 'Selecione ao menos um dia'),
  slots: z.array(publicRentalSlotSchema).min(1, 'Selecione ao menos um horário'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato YYYY-MM-DD'),
  billingType: publicBillingTypeEnum,
})

export type CreateRentalInput = z.infer<typeof createRentalSchema>
export type UpdateRentalInput = z.infer<typeof updateRentalSchema>
export type UpdateRentalPaymentInput = z.infer<typeof updateRentalPaymentSchema>
export type RentalReportQuery = z.infer<typeof rentalReportQuerySchema>
export type PublicRentalInput = z.infer<typeof publicRentalSchema>

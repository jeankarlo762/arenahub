import { z } from 'zod'

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida')

export const manualEntrySchema = z.object({
  type: z.enum(['INCOME', 'EXPENSE'], { errorMap: () => ({ message: 'Escolha receita ou despesa' }) }),
  description: z.string().trim().min(1, 'Descreva o lançamento').max(150),
  amount: z.number({ invalid_type_error: 'Informe o valor' }).positive('O valor deve ser maior que zero'),
  date,
  method: z.enum(['CASH', 'PIX', 'CREDIT_CARD', 'DEBIT_CARD', 'TRANSFER', 'OTHER']).nullable().optional(),
})

export const manualEntryFiltersSchema = z.object({
  startDate: date.optional(),
  endDate: date.optional(),
  type: z.enum(['INCOME', 'EXPENSE']).optional(),
})

export type ManualEntryInput = z.infer<typeof manualEntrySchema>
export type ManualEntryFilters = z.infer<typeof manualEntryFiltersSchema>

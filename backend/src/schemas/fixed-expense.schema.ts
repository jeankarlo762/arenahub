import { z } from 'zod'

export const EXPENSE_CATEGORIES = [
  'RENT', 'UTILITIES', 'PAYROLL', 'INTERNET', 'ACCOUNTING', 'MAINTENANCE', 'TAXES', 'MARKETING', 'OTHER',
] as const
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]

const shape = {
  name: z.string().trim().min(1, 'Nome obrigatório').max(100, 'Máximo de 100 caracteres'),
  category: z.enum(EXPENSE_CATEGORIES, { errorMap: () => ({ message: 'Categoria inválida' }) }),
  // Valor mensal em reais, arredondado em centavos.
  amount: z.coerce
    .number({ invalid_type_error: 'Valor inválido' })
    .finite('Valor inválido')
    .positive('O valor deve ser maior que zero')
    .max(999_999_999, 'Valor acima do limite')
    .transform((v) => Math.round((v + Number.EPSILON) * 100) / 100),
  // Dia do vencimento todo mês; 31 vale o último dia dos meses mais curtos.
  dueDay: z.coerce.number({ invalid_type_error: 'Dia inválido' }).int('Dia inválido').min(1, 'Dia de 1 a 31').max(31, 'Dia de 1 a 31'),
  active: z.boolean(),
  notes: z.string().trim().max(500, 'Máximo de 500 caracteres').nullish().transform((v) => (v === undefined ? undefined : v || null)),
}

export const createFixedExpenseSchema = z.object({
  ...shape,
  category: shape.category.default('OTHER'),
  active: shape.active.default(true),
})

export const updateFixedExpenseSchema = z.object(shape).partial()

export const listFixedExpensesQuerySchema = z.object({
  active: z.enum(['true', 'false']).optional().transform((v) => (v === undefined ? undefined : v === 'true')),
})

export type CreateFixedExpenseInput = z.infer<typeof createFixedExpenseSchema>
export type UpdateFixedExpenseInput = z.infer<typeof updateFixedExpenseSchema>

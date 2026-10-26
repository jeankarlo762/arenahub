import { z } from 'zod'

export const createProductSchema = z.object({
  name: z.string().min(1, 'Nome obrigatório'),
  description: z.string().optional(),
  price: z.number().positive('Preço de venda deve ser positivo'),
  costPrice: z.number().min(0, 'Custo deve ser >= 0').default(0),
  category: z.string().optional(),
  stockQuantity: z.number().int().min(0, 'Quantidade deve ser >= 0').optional().nullable(),
})

export const updateProductSchema = createProductSchema.partial()

export const addProductPhotoSchema = z.object({
  data: z.string().min(1, 'Arquivo obrigatório'),
  mimeType: z.string().min(1, 'Tipo do arquivo obrigatório'),
})

export const createOrderSchema = z.object({
  // Sem `number`: o número da comanda é sempre automático (bar.service.ts).
  customerName: z.string().min(1, 'Nome do cliente obrigatório'),
  // Opcional: quando informado, a comanda é vinculada a um Client existente
  // (ou um novo é criado) casando pelo telefone — ver client.service.ts.
  customerPhone: z.string().max(20, 'Telefone muito longo').optional(),
  notes: z.string().optional(),
})

export const updateOrderSchema = z.object({
  customerName: z.string().min(1).optional(),
  notes: z.string().optional(),
})

export const orderStatusSchema = z.object({
  status: z.enum(['OPEN', 'CLOSED', 'CANCELLED']),
  paymentMethod: z.enum(['CASH', 'PIX', 'CREDIT_CARD', 'DEBIT_CARD', 'TRANSFER']).optional(),
}).refine((d) => d.status !== 'CLOSED' || !!d.paymentMethod, {
  message: 'Forma de pagamento é obrigatória para fechar a comanda',
  path: ['paymentMethod'],
})

const paymentMethodSchema = z.enum(['CASH', 'PIX', 'CREDIT_CARD', 'DEBIT_CARD', 'TRANSFER'])

// Recebimento (total ou parcial) de uma comanda aberta.
export const addPaymentSchema = z.object({
  amount: z.number().positive('Informe o valor recebido'),
  paymentMethod: paymentMethodSchema,
})

// Acréscimo (positivo) ou desconto (negativo) em R$ no valor final.
export const orderAdjustmentSchema = z.object({
  adjustment: z.number().min(-1_000_000).max(1_000_000),
})

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data no formato AAAA-MM-DD')

// Relatório de comandas (todos os filtros opcionais).
// status PARTIAL = aberta com parte já paga.
export const ordersReportFiltersSchema = z.object({
  startDate: isoDate.optional(),
  endDate: isoDate.optional(),
  status: z.enum(['OPEN', 'PARTIAL', 'CLOSED', 'CANCELLED']).optional(),
  customer: z.string().trim().max(100).optional(),
  paymentMethod: paymentMethodSchema.optional(),
  onlyWithBalance: z.enum(['true', 'false']).optional().transform((v) => v === 'true'),
})

export type OrdersReportFilters = z.infer<typeof ordersReportFiltersSchema>

export const addItemSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().positive('Quantidade deve ser positiva'),
})

export const orderFiltersSchema = z.object({
  status: z.enum(['OPEN', 'CLOSED', 'CANCELLED']).optional(),
})

export const barStatsFiltersSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'startDate deve ter o formato AAAA-MM-DD').optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'endDate deve ter o formato AAAA-MM-DD').optional(),
})

export const reopenOrderSchema = z.object({
  clearItems: z.boolean().optional().default(false),
  newCustomerName: z.string().min(1).optional(),
})

export type CreateProductInput = z.infer<typeof createProductSchema>
export type UpdateProductInput = z.infer<typeof updateProductSchema>
export type CreateOrderInput = z.infer<typeof createOrderSchema>
export type UpdateOrderInput = z.infer<typeof updateOrderSchema>
export type AddItemInput = z.infer<typeof addItemSchema>
export type ReopenOrderInput = z.infer<typeof reopenOrderSchema>

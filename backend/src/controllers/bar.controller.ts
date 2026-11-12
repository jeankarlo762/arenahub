import { FastifyRequest, FastifyReply } from 'fastify'
import { z } from 'zod'
import * as barService from '../services/bar.service'
import {
  createProductSchema,
  updateProductSchema,
  addProductPhotoSchema,
  createOrderSchema,
  updateOrderSchema,
  orderStatusSchema,
  addItemSchema,
  orderFiltersSchema,
  barStatsFiltersSchema,
  reopenOrderSchema,
  addPaymentSchema,
  orderAdjustmentSchema,
  ordersReportFiltersSchema,
} from '../schemas/bar.schema'

const createCategorySchema = z.object({
  name: z.string().min(1, 'Nome obrigatório').max(100),
})

function isAdminRole(request: FastifyRequest): boolean {
  return request.user?.role === 'ADMIN'
}

// Remove costPrice (custo do produto, restrito a ADMIN) de dentro
// de items[].product antes de devolver uma comanda para um OPERATOR — mesmo
// tratamento já aplicado a /products, agora estendido às comandas, que
// também trazem o produto completo via include.
type OrderWithItems = {
  items?: Array<{ product?: (Record<string, unknown> & { costPrice?: unknown }) | null } & Record<string, unknown>>
} & Record<string, unknown>

function redactOrderCost<T extends OrderWithItems | null | undefined>(order: T): T {
  if (!order) return order
  return {
    ...order,
    items: order.items?.map((item) => {
      if (!item.product) return item
      const { costPrice: _costPrice, ...productRest } = item.product // custo só para admin
      return { ...item, product: productRest }
    }),
  } as T
}

function sendOrder<T extends OrderWithItems | null | undefined>(request: FastifyRequest, reply: FastifyReply, order: T) {
  return reply.send(isAdminRole(request) ? order : redactOrderCost(order))
}

// Products
export async function listProducts(request: FastifyRequest, reply: FastifyReply) {
  const { active } = (request.query as { active?: string })
  const activeOnly = active === 'true' ? true : active === 'false' ? false : undefined
  const products = await barService.listProducts(activeOnly)
  if (isAdminRole(request)) return reply.send(products)
  return reply.send(products.map(({ costPrice: _costPrice, ...rest }) => rest))
}

export async function createProduct(request: FastifyRequest, reply: FastifyReply) {
  const input = createProductSchema.parse(request.body)
  return reply.status(201).send(await barService.createProduct(input))
}

export async function updateProduct(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const input = updateProductSchema.parse(request.body)
  return reply.send(await barService.updateProduct(request.params.id, input))
}

export async function deleteProduct(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  return reply.send(await barService.deleteProduct(request.params.id))
}

export async function setProductPhoto(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const input = addProductPhotoSchema.parse(request.body)
  return reply.status(201).send(await barService.setProductPhoto(request.params.id, input))
}

export async function removeProductPhoto(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  await barService.removeProductPhoto(request.params.id)
  return reply.status(204).send()
}

// Orders
export async function listOrders(request: FastifyRequest, reply: FastifyReply) {
  const { status } = orderFiltersSchema.parse(request.query)
  const orders = await barService.listOrders(status)
  if (isAdminRole(request)) return reply.send(orders)
  return reply.send(orders.map((order) => redactOrderCost(order)))
}

export async function getOrder(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  return sendOrder(request, reply, await barService.getOrder(request.params.id))
}

export async function createOrder(request: FastifyRequest, reply: FastifyReply) {
  const input = createOrderSchema.parse(request.body)
  const order = await barService.createOrder(input)
  reply.status(201)
  return sendOrder(request, reply, order)
}

export async function updateOrder(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const input = updateOrderSchema.parse(request.body)
  return sendOrder(request, reply, await barService.updateOrder(request.params.id, input))
}

export async function deleteOrder(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  await barService.deleteOrder(request.params.id)
  return reply.status(204).send()
}

export async function updateOrderStatus(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const { status, paymentMethod } = orderStatusSchema.parse(request.body)
  return sendOrder(request, reply, await barService.updateOrderStatus(request.params.id, status, paymentMethod))
}

export async function addItem(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const input = addItemSchema.parse(request.body)
  const order = await barService.addItem(request.params.id, input)
  reply.status(201)
  return sendOrder(request, reply, order)
}

export async function getBarStats(request: FastifyRequest, reply: FastifyReply) {
  const { startDate, endDate } = barStatsFiltersSchema.parse(request.query)
  const today = new Date().toISOString().slice(0, 10)
  return reply.send(await barService.getBarStats(startDate ?? today, endDate ?? today))
}

export async function getTopClients(_request: FastifyRequest, reply: FastifyReply) {
  return reply.send(await barService.getTopClients())
}

export async function getOrderByNumber(
  request: FastifyRequest<{ Params: { number: string } }>,
  reply: FastifyReply,
) {
  const number = parseInt(request.params.number)
  if (!number || number <= 0) return reply.status(400).send({ message: 'Número inválido' })
  const order = await barService.getOrderByNumber(number)
  return sendOrder(request, reply, order ?? null)
}

// Categories
export async function listCategories(_request: FastifyRequest, reply: FastifyReply) {
  return reply.send(await barService.listCategories())
}

export async function createCategory(request: FastifyRequest, reply: FastifyReply) {
  const { name } = createCategorySchema.parse(request.body)
  return reply.status(201).send(await barService.createCategory(name.trim()))
}

export async function deleteCategory(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  await barService.deleteCategory(request.params.id)
  return reply.status(204).send()
}

export async function reopenOrder(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const { clearItems, newCustomerName } = reopenOrderSchema.parse(request.body)
  return sendOrder(request, reply, await barService.reopenOrder(request.params.id, clearItems, newCustomerName))
}

export async function removeItem(
  request: FastifyRequest<{ Params: { id: string; itemId: string } }>,
  reply: FastifyReply,
) {
  return sendOrder(request, reply, await barService.removeItem(request.params.id, request.params.itemId))
}

// Recebimento parcial ou total — a comanda só fecha quando o saldo zera.
export async function addPayment(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const { amount, paymentMethod } = addPaymentSchema.parse(request.body)
  return sendOrder(request, reply, await barService.addPayment(request.params.id, amount, paymentMethod))
}

export async function removePayment(
  request: FastifyRequest<{ Params: { id: string; transactionId: string } }>,
  reply: FastifyReply,
) {
  return sendOrder(request, reply, await barService.removePayment(request.params.id, request.params.transactionId))
}

export async function setAdjustment(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const { adjustment } = orderAdjustmentSchema.parse(request.body)
  return sendOrder(request, reply, await barService.setAdjustment(request.params.id, adjustment))
}

export async function getOrdersReport(request: FastifyRequest, reply: FastifyReply) {
  const filters = ordersReportFiltersSchema.parse(request.query)
  return reply.send(await barService.getOrdersReport(filters))
}

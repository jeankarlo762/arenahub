import { FastifyInstance } from 'fastify'
import * as barController from '../controllers/bar.controller'
import { authenticate, requireAdmin, requireTenant } from '../shared/http/auth'

export async function barRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)
  app.addHook('preHandler', requireTenant)

  // Categories
  app.get('/categories', { preHandler: requireAdmin }, barController.listCategories)
  app.post('/categories', { preHandler: requireAdmin }, barController.createCategory)
  app.delete<{ Params: { id: string } }>('/categories/:id', { preHandler: requireAdmin }, barController.deleteCategory)

  // Products
  app.get('/products', barController.listProducts)
  app.post('/products', { preHandler: requireAdmin }, barController.createProduct)
  app.put<{ Params: { id: string } }>('/products/:id', { preHandler: requireAdmin }, barController.updateProduct)
  app.delete<{ Params: { id: string } }>('/products/:id', { preHandler: requireAdmin }, barController.deleteProduct)
  app.post<{ Params: { id: string } }>('/products/:id/photo', { preHandler: requireAdmin }, barController.setProductPhoto)
  app.delete<{ Params: { id: string } }>('/products/:id/photo', { preHandler: requireAdmin }, barController.removeProductPhoto)

  // Stats
  app.get('/stats', { preHandler: requireAdmin }, barController.getBarStats)
  app.get('/top-clients', barController.getTopClients)

  // Orders
  app.get('/orders/report', barController.getOrdersReport)
  app.get('/orders', barController.listOrders)
  app.post('/orders', barController.createOrder)
  app.get('/orders/by-number/:number', barController.getOrderByNumber)
  app.get('/orders/:id', barController.getOrder)
  app.put('/orders/:id', barController.updateOrder)
  app.delete<{ Params: { id: string } }>('/orders/:id', { preHandler: requireAdmin }, barController.deleteOrder)
  app.patch('/orders/:id/status', barController.updateOrderStatus)
  app.patch('/orders/:id/reopen', barController.reopenOrder)
  app.post('/orders/:id/items', barController.addItem)
  app.delete('/orders/:id/items/:itemId', barController.removeItem)
  // Recebimentos (pagamento parcial) e acréscimo/desconto no valor final
  app.post('/orders/:id/payments', barController.addPayment)
  app.delete('/orders/:id/payments/:transactionId', barController.removePayment)
  app.put('/orders/:id/adjustment', barController.setAdjustment)
}

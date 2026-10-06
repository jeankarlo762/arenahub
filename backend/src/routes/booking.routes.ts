import { FastifyInstance } from 'fastify'
import * as bookingController from '../controllers/booking.controller'
import { authenticate, requireTenant, requireAdmin } from '../middlewares/auth'

export async function bookingRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)
  app.addHook('preHandler', requireTenant)

  app.get('/notifications', bookingController.getNotifications)
  app.get('/stats', bookingController.getStats)
  app.get('/', bookingController.list)
  app.post('/', bookingController.create)
  app.get('/:id', bookingController.getById)
  app.put('/:id', bookingController.update)
  app.patch<{ Params: { id: string } }>('/:id/transfer', { preHandler: requireAdmin }, bookingController.transfer)
  app.patch('/:id/status', bookingController.updateStatus)
  app.post('/:id/payment', bookingController.createPayment)
  app.patch('/:id/payment', bookingController.updatePayment)
  app.delete<{ Params: { id: string } }>('/:id', { preHandler: requireAdmin }, bookingController.remove)
}

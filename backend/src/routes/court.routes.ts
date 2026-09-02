import { FastifyInstance, RouteHandlerMethod } from 'fastify'
import * as courtController from '../controllers/court.controller'
import { authenticate, requireAdmin, requireTenant } from '../middlewares/auth'

export async function courtRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)
  app.addHook('preHandler', requireTenant)

  app.get('/', courtController.list)
  app.get('/occupancy', courtController.getOccupancy)
  app.post('/', courtController.create)
  app.get('/:id', courtController.getById)
  app.put('/:id', courtController.update)
  app.delete('/:id', courtController.deactivate)
  // Exclusão do ponto de vista do cliente — só ADMIN. Não apaga a linha do
  // banco nem agendamentos/locações/torneios ligados a ela, só faz a quadra
  // sumir de toda tela/lista/link público; ver deleteCourt em court.service.ts.
  app.delete('/:id/exclude', { preHandler: requireAdmin }, courtController.remove as RouteHandlerMethod)
  app.get('/:id/current-booking', courtController.getCurrentBooking)
  app.get('/:id/availability', courtController.getAvailability)
  app.get('/:id/schedule', courtController.getSchedule)
  app.put('/:id/schedule', courtController.updateSchedule)
  app.get('/:id/photos', courtController.listPhotos)
  app.post('/:id/photos', courtController.addPhoto)
  app.delete('/:id/photos/:photoId', courtController.deletePhoto)
  app.get('/:id/slot-prices', courtController.listSlotPrices)
  app.put('/:id/slot-prices', courtController.upsertSlotPrice)
  app.delete('/:id/slot-prices', courtController.deleteSlotPrice)
}

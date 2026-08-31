import { FastifyInstance, RouteHandlerMethod } from 'fastify'
import * as unitController from '../controllers/unit.controller'
import { authenticate, requireAdmin, requireTenant } from '../middlewares/auth'

const admin = { preHandler: requireAdmin }

export async function unitRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)
  app.addHook('preHandler', requireTenant)

  app.get('/units', unitController.listUnits)
  app.post('/units', admin, unitController.createUnit as RouteHandlerMethod)
  app.put('/units/:id', admin, unitController.updateUnit as RouteHandlerMethod)
  app.delete('/units/:id', admin, unitController.deleteUnit as RouteHandlerMethod)
}

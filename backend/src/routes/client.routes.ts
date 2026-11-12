import { FastifyInstance, RouteHandlerMethod } from 'fastify'
import * as clientController from '../controllers/client.controller'
import { authenticate, requireAdmin, requireTenant } from '../shared/http/auth'

const admin = { preHandler: requireAdmin }

export async function clientRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)
  app.addHook('preHandler', requireTenant)
  app.get('/clients', clientController.listClients)
  app.get('/clients/:id', clientController.getClient)
  app.get('/clients/:id/history', clientController.getClientHistory)
  app.post('/clients', admin, clientController.createClient as RouteHandlerMethod)
  app.put('/clients/:id', admin, clientController.updateClient as RouteHandlerMethod)
  app.delete('/clients/:id', admin, clientController.deleteClient as RouteHandlerMethod)
}

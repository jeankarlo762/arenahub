import { FastifyInstance } from 'fastify'
import * as landingPageController from '../controllers/landing-page.controller'
import { authenticate, requireAdmin, requireTenant } from '../middlewares/auth'
import { requireModule } from '../middlewares/module'

export async function landingPageRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)
  app.addHook('preHandler', requireTenant)
  app.addHook('preHandler', requireAdmin)
  app.addHook('preHandler', requireModule('landingpage'))

  app.get('/', landingPageController.get)
  app.put('/', landingPageController.update)
  app.put('/publish', landingPageController.publish)
  app.post('/assets', landingPageController.addAsset)
  app.delete('/assets/:assetId', landingPageController.removeAsset)
  app.get('/export', landingPageController.exportProject)
  app.get('/stats', landingPageController.getStats)
}

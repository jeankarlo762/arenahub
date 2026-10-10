import { FastifyInstance } from 'fastify'
import multipart from '@fastify/multipart'
import * as landingPageController from '../controllers/landing-page.controller'
import { authenticate, requireAdmin, requireTenant } from '../middlewares/auth'
import { requireModule } from '../middlewares/module'

export async function landingPageRoutes(app: FastifyInstance) {
  await app.register(multipart, { limits: { fileSize: 15 * 1024 * 1024, files: 1 } })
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
  app.post('/import', landingPageController.importProject)
  app.delete('/import', landingPageController.removeImportedProject)
  app.get('/stats', landingPageController.getStats)
}

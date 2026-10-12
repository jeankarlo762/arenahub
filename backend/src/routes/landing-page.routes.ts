import { FastifyInstance } from 'fastify'
import multipart from '@fastify/multipart'
import * as landingPageController from '../controllers/landing-page.controller'
import { MAX_UPLOAD_BYTES } from '../services/landing-site-import.service'
import { authenticate, requireAdmin, requireTenant } from '../middlewares/auth'
import { requireModule } from '../middlewares/module'

export async function landingPageRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)
  app.addHook('preHandler', requireTenant)
  app.addHook('preHandler', requireAdmin)
  app.addHook('preHandler', requireModule('landingpage'))

  await app.register(multipart, { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } })

  app.get('/', landingPageController.get)
  app.put('/', landingPageController.update)
  app.put('/publish', landingPageController.publish)
  app.post('/assets', landingPageController.addAsset)
  app.delete('/assets/:assetId', landingPageController.removeAsset)
  app.get('/export', landingPageController.exportProject)
  app.get('/stats', landingPageController.getStats)

  // Importar um site pronto (.zip/.html) como página pública
  app.post('/import', landingPageController.importSite)
  app.delete('/import', landingPageController.removeImport)
  app.put('/mode', landingPageController.setMode)
  app.post('/import/preview', landingPageController.createPreview)
}

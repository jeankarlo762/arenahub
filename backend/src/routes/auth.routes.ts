import { FastifyInstance } from 'fastify'
import * as authController from '../controllers/auth.controller'
import { authenticate } from '../shared/http/auth'

// Limite rígido para endpoints sensíveis a força bruta (login/OTP).
const strictLimit = { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }
// A renovação roda a cada carregamento de página (sessão em cookie) e várias pessoas da
// mesma arena costumam sair pelo mesmo IP. O token é aleatório (não dá para adivinhar),
// então o limite só segura abuso; com 10/min a equipe era deslogada ao abrir várias abas.
const refreshLimit = { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } }

export async function authRoutes(app: FastifyInstance) {
  app.post('/login', strictLimit, authController.login)
  app.post('/masterkey', strictLimit, authController.masterKeyLogin)
  app.post('/refresh', refreshLimit, authController.refresh)
  app.post('/logout', authController.logout)
  app.get('/me', { preHandler: [authenticate] }, authController.getMe)
  app.patch('/me', { preHandler: [authenticate] }, authController.updateMe)
  app.post('/forgot-password', strictLimit, authController.forgotPassword)
  app.post('/verify-reset-code', strictLimit, authController.verifyResetCode)
  app.post('/reset-password', strictLimit, authController.resetPassword)

}

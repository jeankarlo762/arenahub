import { FastifyInstance } from 'fastify'
import { authRoutes } from './auth.routes'
import { courtRoutes } from './court.routes'
import { bookingRoutes } from './booking.routes'
import { tournamentRoutes } from './tournament.routes'
import { financialRoutes } from './financial.routes'
import { userRoutes } from './user.routes'
import { barRoutes } from './bar.routes'
import { settingsRoutes } from './settings.routes'
import { clientRoutes } from './client.routes'
import { rentalRoutes } from './rental.routes'
import { playerRoutes } from './player.routes'
import { unitRoutes } from './unit.routes'
import { superAdminRoutes } from './superadmin.routes'
import { pipelineRoutes } from './pipeline.routes'
import { leadRoutes, nichoRoutes } from './lead.routes'
import { campaignRoutes } from './campaign.routes'
import { briefingRoutes } from './briefing.routes'
import { publicRoutes } from './public.routes'
import { auditRoutes } from './audit.routes'
import { supportRoutes } from './support.routes'
import { emailRoutes } from './email.routes'
import { zapsignRoutes } from './zapsign.routes'
import { marketingRoutes } from './marketing.routes'
import { landingPageRoutes } from './landing-page.routes'
import { crmIntegrationRoutes } from './crm-integration.routes'

export async function registerRoutes(app: FastifyInstance) {
  app.register(authRoutes, { prefix: '/api/auth' })
  app.register(courtRoutes, { prefix: '/api/courts' })
  app.register(bookingRoutes, { prefix: '/api/bookings' })
  app.register(tournamentRoutes, { prefix: '/api/tournaments' })
  app.register(financialRoutes, { prefix: '/api/financial' })
  app.register(userRoutes, { prefix: '/api/users' })
  app.register(barRoutes, { prefix: '/api/bar' })
  app.register(settingsRoutes, { prefix: '/api/settings' })
  app.register(clientRoutes, { prefix: '/api' })
  app.register(rentalRoutes, { prefix: '/api' })
  app.register(playerRoutes, { prefix: '/api' })
  app.register(unitRoutes, { prefix: '/api' })
  app.register(superAdminRoutes, { prefix: '/api/superadmin' })
  app.register(pipelineRoutes, { prefix: '/api/superadmin/pipeline' })
  app.register(nichoRoutes, { prefix: '/api/superadmin/nichos' })
  app.register(leadRoutes, { prefix: '/api/superadmin/leads' })
  app.register(campaignRoutes, { prefix: '/api/superadmin/campaigns' })
  app.register(briefingRoutes, { prefix: '/api/superadmin/briefing' })
  app.register(publicRoutes, { prefix: '/api/public' })
  app.register(auditRoutes, { prefix: '/api/audit' })
  app.register(supportRoutes, { prefix: '/api/support' })

  // Import dinâmico: @whiskeysockets/baileys depende de um binário nativo
  // (whatsapp-rust-bridge) que pode falhar em algumas plataformas/ambientes
  // (ex.: Windows sem toolchain de build). Uma falha aqui não pode derrubar
  // o servidor inteiro — só desativa as rotas de WhatsApp nesta instância.
  try {
    const { whatsappRoutes } = await import('./whatsapp.routes')
    app.register(whatsappRoutes, { prefix: '/api/settings/whatsapp' })
  } catch (err) {
    app.log.error({ err }, 'Módulo de WhatsApp (Baileys) não pôde ser carregado — rotas de WhatsApp desativadas nesta instância.')
  }

  app.register(emailRoutes, { prefix: '/api/email' })
  app.register(zapsignRoutes, { prefix: '/api/zapsign' })
  app.register(marketingRoutes, { prefix: '/api/marketing' })
  app.register(landingPageRoutes, { prefix: '/api/landing-page' })
  // Integração server-to-server do CRM MK: autenticada só por x-api-key (sem JWT/tenant).
  app.register(crmIntegrationRoutes, { prefix: '/api/integrations/crm' })
}

import { FastifyInstance, FastifyRequest, RouteHandlerMethod } from 'fastify'
import * as settingsController from '../controllers/settings.controller'
import * as weatherController from '../controllers/weather.controller'
import { authenticate, requireAdmin } from '../shared/http/auth'
import { prisma } from '../shared/config/database'
import * as arenaLogoService from '../services/arena-logo.service'
import * as establishmentService from '../services/establishment.service'
import { establishmentSchema } from '../schemas/establishment.schema'
import { setArenaLogoSchema } from '../schemas/arena-logo.schema'
import * as courtBandService from '../services/court-band.service'
import { setCourtBandsSchema, setSharedBandsSchema, courtIdParamSchema } from '../schemas/court-band.schema'
import * as waMessages from '../services/whatsapp-messages.service'
import { whatsAppMessageSchema, ownerNumberSchema, messageIdParamSchema } from '../schemas/whatsapp-message.schema'

const admin = { preHandler: requireAdmin }

export async function settingsRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)

  // Identificação da arena no seletor da barra lateral: nome, cidade, logo e as cores do painel
  // (Configurações > Estabelecimento). Lido por todo usuário da arena — o tema vale para todos.
  app.get('/arena', async (req: FastifyRequest, reply) => {
    if (!req.user.tenantId) return reply.send(null)
    const tenant = await prisma.tenant.findUnique({
      where: { id: req.user.tenantId },
      select: { name: true, weatherCity: true, brandPrimary: true, brandSecondary: true, brandTertiary: true },
    })
    const logoId = await arenaLogoService.getLogoId(req.user.tenantId)
    return reply.send({
      name: tenant?.name ?? null,
      city: tenant?.weatherCity ?? null,
      logoId,
      brand: {
        primary: tenant?.brandPrimary ?? null,
        secondary: tenant?.brandSecondary ?? null,
        tertiary: tenant?.brandTertiary ?? null,
      },
    })
  })

  // Configurações → Estabelecimento: cores do painel, horário de abrir/fechar e duração única.
  app.get('/establishment', async (req: FastifyRequest, reply) => {
    if (!req.user.tenantId) return reply.status(403).send({ message: 'Arena não identificada' })
    return reply.send(await establishmentService.getEstablishment(req.user.tenantId))
  })
  app.put('/establishment', admin, async (req: FastifyRequest, reply) => {
    if (!req.user.tenantId) return reply.status(403).send({ message: 'Arena não identificada' })
    const input = establishmentSchema.parse(req.body)
    return reply.send(await establishmentService.saveEstablishment(req.user.tenantId, input))
  })

  // Logo da arena: envio em base64 (já redimensionado no navegador) e remoção. Só ADMIN.
  app.put('/logo', admin, async (req: FastifyRequest, reply) => {
    const { data } = setArenaLogoSchema.parse(req.body)
    return reply.send(await arenaLogoService.setLogo(req.user.tenantId as string, data))
  })
  app.delete('/logo', admin, async (req: FastifyRequest, reply) => {
    await arenaLogoService.removeLogo(req.user.tenantId as string)
    return reply.status(204).send()
  })

  app.get('/booking-slug', settingsController.getBookingSlug)
  app.put('/booking-slug', admin, settingsController.setBookingSlug as RouteHandlerMethod)
  app.get('/payment-fees', settingsController.getPaymentFees)
  app.put('/payment-fees/:method', admin, settingsController.upsertPaymentFee as RouteHandlerMethod)

  // Previsão do tempo: probabilidade de chuva por hora (indicador nos agendamentos)
  app.get('/weather', weatherController.getRainForecast)
  app.get('/weather-city', weatherController.getWeatherCity)
  app.put('/weather-city', admin, weatherController.setWeatherCity as RouteHandlerMethod)
  app.put('/weather-location', admin, weatherController.setWeatherLocation as RouteHandlerMethod)
  app.delete('/weather-city', admin, weatherController.clearWeatherCity as RouteHandlerMethod)

  app.get('/business-hours', settingsController.getBusinessHours)
  app.put('/business-hours', admin, settingsController.setBusinessHours as RouteHandlerMethod)

  // Turnos: criados livremente pelo tenant, cada um com faixa de horário e
  // preço/promoção próprios
  app.get('/shifts', settingsController.getShifts)
  app.post('/shifts', admin, settingsController.createShift as RouteHandlerMethod)
  app.put('/shifts/:key', admin, settingsController.updateShift as RouteHandlerMethod)
  app.delete('/shifts/:key', admin, settingsController.deleteShift as RouteHandlerMethod)

  // Faixas de horário por quadra (Configurações → Horários): Manhã, Tarde,
  // Horário nobre, Noite… com horário, intervalo, preço e promoção próprios.
  // Mesmas faixas para todas as quadras (padrão; flag court_specific_bands
  // desligada) — um conjunto só, gravado em cada quadra.
  app.get('/bands', async (_req: FastifyRequest, reply) => {
    return reply.send(await courtBandService.getSharedBands())
  })
  app.put('/bands', admin, async (req: FastifyRequest, reply) => {
    const { slotMinutes, bands } = setSharedBandsSchema.parse(req.body)
    return reply.send(await courtBandService.setSharedBands(slotMinutes, bands))
  })
  app.get('/courts/:courtId/bands', async (req: FastifyRequest, reply) => {
    const { courtId } = courtIdParamSchema.parse(req.params)
    return reply.send(await courtBandService.getCourtBands(courtId))
  })
  app.put('/courts/:courtId/bands', admin, async (req: FastifyRequest, reply) => {
    const { courtId } = courtIdParamSchema.parse(req.params)
    const { bands } = setCourtBandsSchema.parse(req.body)
    return reply.send(await courtBandService.setCourtBands(courtId, bands))
  })
  app.post('/courts/:courtId/bands/copy-to-all', admin, async (req: FastifyRequest, reply) => {
    const { courtId } = courtIdParamSchema.parse(req.params)
    return reply.send(await courtBandService.copyBandsToAllCourts(courtId))
  })

  // Configurações Gerais: liga/desliga funções específicas por módulo
  // Apaga todas as informações da arena (Configurações > Geral > Resetar sistema)
  // Mensagens automáticas de WhatsApp: gatilho + destinatário + texto com variáveis.
  app.get('/whatsapp-messages', async (req: FastifyRequest, reply) => {
    return reply.send(await waMessages.listMessages(req.user.tenantId as string))
  })
  app.post('/whatsapp-messages', admin, async (req: FastifyRequest, reply) => {
    const input = whatsAppMessageSchema.parse(req.body)
    return reply.status(201).send(await waMessages.createMessage(req.user.tenantId as string, input))
  })
  app.put('/whatsapp-messages/:id', admin, async (req: FastifyRequest, reply) => {
    const { id } = messageIdParamSchema.parse(req.params)
    return reply.send(await waMessages.updateMessage(id, whatsAppMessageSchema.parse(req.body)))
  })
  app.delete('/whatsapp-messages/:id', admin, async (req: FastifyRequest, reply) => {
    const { id } = messageIdParamSchema.parse(req.params)
    await waMessages.deleteMessage(id)
    return reply.status(204).send()
  })
  app.put('/whatsapp-owner-number', admin, async (req: FastifyRequest, reply) => {
    const { ownerNumber } = ownerNumberSchema.parse(req.body)
    return reply.send(await waMessages.setOwnerNumber(req.user.tenantId as string, ownerNumber))
  })

  app.post('/reset-system', admin, settingsController.resetSystem as RouteHandlerMethod)

  app.get('/feature-flags', settingsController.getFeatureFlags)
  app.put('/feature-flags', admin, settingsController.setFeatureFlags as RouteHandlerMethod)

  // Faixas de horário: horário nobre, valor por faixa e promoção
  app.get('/time-periods', settingsController.listTimePeriods)
  app.post('/time-periods', admin, settingsController.createTimePeriod as RouteHandlerMethod)
  app.put('/time-periods/:id', admin, settingsController.updateTimePeriod as RouteHandlerMethod)
  app.delete('/time-periods/:id', admin, settingsController.deleteTimePeriod as RouteHandlerMethod)
  app.patch('/time-periods/:id/active', admin, settingsController.setTimePeriodActive as RouteHandlerMethod)

  // Alertas de falha de envio (WhatsApp/e-mail) — SystemAlert não é um
  // TENANT_MODEL (middleware de isolamento não filtra sozinho), então o
  // escopo por tenant é explícito aqui. Os alertas de todas as arenas ficam
  // no módulo ArenaHub do CRM (/api/integrations/crm/admin/alerts).
  app.get('/alerts', admin, async (request, reply) => {
    const alerts = await prisma.systemAlert.findMany({
      where: { tenantId: request.user.tenantId as string, resolved: false },
      orderBy: { createdAt: 'desc' },
      take: 50,
    })
    return reply.send(alerts)
  })

  app.patch(
    '/alerts/:id/resolve',
    admin,
    async (request: FastifyRequest<{ Params: { id: string } }>, reply) => {
      const { id } = request.params
      const alert = await prisma.systemAlert.findFirst({ where: { id, tenantId: request.user.tenantId as string } })
      if (!alert) {
        return reply.status(404).send({ error: true, message: 'Alerta não encontrado', code: 'NOT_FOUND' })
      }
      const updated = await prisma.systemAlert.update({ where: { id: alert.id }, data: { resolved: true } })
      return reply.send(updated)
    },
  )
}

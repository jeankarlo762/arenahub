import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import * as bookingController from '../controllers/booking.controller'
import * as rotatingService from '../services/rotating.service'
import * as bookingOrderService from '../services/booking-order.service'
import { getBooking } from '../services/booking.service'
import { authenticate, requireTenant, requireAdmin } from '../shared/http/auth'

// Inscrição no rotativo pela agenda (operador): mesma regra do link público.
const rotatingJoinSchema = z.object({
  courtId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  customerName: z.string().trim().min(1, 'Informe o nome').max(100),
  customerPhone: z.string().max(25).optional().nullable(),
  friends: z.array(z.string().trim().min(1).max(100)).max(49).default([]),
})

// Rateio do valor da quadra entre pessoas (cada uma ganha a própria comanda).
const splitSchema = z.object({
  people: z.array(z.object({
    name: z.string().trim().min(1, 'Informe o nome').max(100),
    phone: z.string().max(25).optional().nullable(),
  })).min(2, 'Informe ao menos 2 pessoas').max(50),
})

export async function bookingRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)
  app.addHook('preHandler', requireTenant)

  app.get('/notifications', bookingController.getNotifications)
  app.get('/stats', bookingController.getStats)
  app.get('/', bookingController.list)
  app.post('/', bookingController.create)
  // Rotativo: inscrever participantes (cria a sessão se for o primeiro) e remover.
  app.post('/rotating', async (request, reply) => {
    const body = rotatingJoinSchema.parse(request.body)
    const result = await rotatingService.joinRotatingSession({
      ...body,
      tenantId: request.user.tenantId as string,
      source: 'MANUAL',
    })
    return reply.status(201).send(await getBooking(result.bookingId))
  })
  app.delete<{ Params: { id: string; participantId: string } }>('/:id/participants/:participantId', async (request, reply) => {
    await getBooking(request.params.id)
    await rotatingService.removeParticipant(request.params.id, request.params.participantId)
    return reply.send(await getBooking(request.params.id))
  })
  // Dividir o valor da quadra (e desfazer a divisão) — enquanto nenhuma comanda dele foi paga ou fechada.
  app.put<{ Params: { id: string } }>('/:id/split', async (request, reply) => {
    const { people } = splitSchema.parse(request.body)
    await getBooking(request.params.id)
    await bookingOrderService.setBookingSplit(request.params.id, people)
    return reply.send(await getBooking(request.params.id))
  })
  app.delete<{ Params: { id: string } }>('/:id/split', async (request, reply) => {
    await getBooking(request.params.id)
    await bookingOrderService.clearBookingSplit(request.params.id)
    return reply.send(await getBooking(request.params.id))
  })
  // Abrir a comanda do agendamento agora: o valor da quadra entra na comanda aberta
  // do cliente (unifica com o consumo do bar) ou numa comanda nova.
  app.post<{ Params: { id: string } }>('/:id/order', async (request, reply) => {
    await getBooking(request.params.id)
    await bookingOrderService.openBookingOrderNow(request.params.id)
    return reply.send(await getBooking(request.params.id))
  })
  app.get('/:id', bookingController.getById)
  app.put('/:id', bookingController.update)
  app.patch<{ Params: { id: string } }>('/:id/transfer', { preHandler: requireAdmin }, bookingController.transfer)
  app.patch('/:id/status', bookingController.updateStatus)
  app.post('/:id/payment', bookingController.createPayment)
  app.patch('/:id/payment', bookingController.updatePayment)
  app.delete<{ Params: { id: string } }>('/:id', { preHandler: requireAdmin }, bookingController.remove)
}

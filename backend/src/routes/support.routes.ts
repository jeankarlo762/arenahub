import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { z } from 'zod'
import { prisma } from '../config/database'
import { authenticate } from '../middlewares/auth'
import { sendTicketMessageSchema } from '../schemas/support.schema'
import * as supportService from '../services/support.service'

const createTicketSchema = z.object({
  title: z.string().min(1, 'Título obrigatório').max(200),
  description: z.string().min(1, 'Descrição obrigatória').max(5000),
  attachmentBase64: z.string().optional().nullable(),
  attachmentName: z.string().optional().nullable(),
})

async function getOwnTicket(id: string, userId: string) {
  const ticket = await prisma.supportTicket.findUnique({ where: { id } })
  if (!ticket || ticket.userId !== userId) return null
  return ticket
}

export async function supportRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)

  app.get('/tickets', async (req: FastifyRequest, reply: FastifyReply) => {
    const tickets = await prisma.supportTicket.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { messages: true } } },
    })
    return reply.send(tickets)
  })

  app.get('/tickets/:id/messages', async (req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
    const ticket = await getOwnTicket(req.params.id, req.user.id)
    if (!ticket) {
      return reply.status(404).send({ error: true, message: 'Ticket não encontrado', code: 'NOT_FOUND' })
    }
    return reply.send(await supportService.listTicketMessages(ticket.id))
  })

  app.post('/tickets/:id/messages', async (req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
    const ticket = await getOwnTicket(req.params.id, req.user.id)
    if (!ticket) {
      return reply.status(404).send({ error: true, message: 'Ticket não encontrado', code: 'NOT_FOUND' })
    }
    const input = sendTicketMessageSchema.parse(req.body)
    const user = await prisma.user.findUnique({ where: { id: req.user.id }, select: { name: true } })

    const message = await supportService.addTicketMessage(ticket.id, {
      authorType: 'TENANT',
      authorName: user?.name ?? null,
      body: input.body,
      attachmentBase64: input.attachmentBase64 ?? null,
      attachmentName: input.attachmentName ?? null,
    })
    return reply.status(201).send(message)
  })

  app.post('/tickets', async (req: FastifyRequest, reply: FastifyReply) => {
    const input = createTicketSchema.parse(req.body)

    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { id: true, name: true, email: true, tenantId: true, tenant: { select: { name: true } } },
    })

    const ticket = await prisma.supportTicket.create({
      data: {
        tenantId: user?.tenantId ?? null,
        tenantName: user?.tenant?.name ?? null,
        userId: req.user.id,
        userName: user?.name ?? null,
        userEmail: user?.email ?? null,
        title: input.title,
        description: input.description,
        attachmentBase64: input.attachmentBase64 ?? null,
        attachmentName: input.attachmentName ?? null,
        status: 'OPEN',
      },
    })

    return reply.status(201).send(ticket)
  })
}

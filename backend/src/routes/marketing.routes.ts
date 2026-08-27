import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { z } from 'zod'
import { authenticate, requireTenant } from '../middlewares/auth'
import * as marketingService from '../services/marketing.service'
import {
  createCouponSchema,
  updateCouponSchema,
  createPromotionSchema,
  updatePromotionSchema,
} from '../schemas/marketing.schema'

export async function marketingRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)
  app.addHook('preHandler', requireTenant)

  // ---------- Cupons ----------
  app.get('/coupons', async (_req: FastifyRequest, reply: FastifyReply) => {
    return reply.send(await marketingService.listCoupons())
  })

  app.post('/coupons', async (req: FastifyRequest, reply: FastifyReply) => {
    const input = createCouponSchema.parse(req.body)
    return reply.status(201).send(await marketingService.createCoupon(input))
  })

  app.put<{ Params: { id: string } }>('/coupons/:id', async (req, reply: FastifyReply) => {
    const input = updateCouponSchema.parse(req.body)
    return reply.send(await marketingService.updateCoupon(req.params.id, input))
  })

  app.delete<{ Params: { id: string } }>('/coupons/:id', async (req, reply: FastifyReply) => {
    await marketingService.deleteCoupon(req.params.id)
    return reply.status(204).send()
  })

  app.get<{ Params: { id: string } }>('/coupons/:id/redemptions', async (req, reply: FastifyReply) => {
    return reply.send(await marketingService.listCouponRedemptions(req.params.id))
  })

  app.get('/coupons/stats', async (_req: FastifyRequest, reply: FastifyReply) => {
    return reply.send(await marketingService.getCouponStats())
  })

  // ---------- Promoções ----------
  app.get('/promotions', async (_req: FastifyRequest, reply: FastifyReply) => {
    return reply.send(await marketingService.listPromotions())
  })

  app.get('/promotions/active', async (
    req: FastifyRequest<{ Querystring: { date?: string } }>,
    reply: FastifyReply,
  ) => {
    const { date } = z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato AAAA-MM-DD').optional(),
    }).parse(req.query)
    return reply.send(await marketingService.listActivePromotions(date))
  })

  app.get<{ Params: { id: string } }>('/promotions/:id', async (req, reply: FastifyReply) => {
    return reply.send(await marketingService.getPromotion(req.params.id))
  })

  app.post('/promotions', async (req: FastifyRequest, reply: FastifyReply) => {
    const input = createPromotionSchema.parse(req.body)
    return reply.status(201).send(await marketingService.createPromotion(input))
  })

  app.put<{ Params: { id: string } }>('/promotions/:id', async (req, reply: FastifyReply) => {
    const input = updatePromotionSchema.parse(req.body)
    return reply.send(await marketingService.updatePromotion(req.params.id, input))
  })

  app.patch<{ Params: { id: string } }>('/promotions/:id/active', async (req, reply: FastifyReply) => {
    const { active } = z.object({ active: z.boolean() }).parse(req.body)
    return reply.send(await marketingService.togglePromotion(req.params.id, active))
  })

  app.delete<{ Params: { id: string } }>('/promotions/:id', async (req, reply: FastifyReply) => {
    await marketingService.deletePromotion(req.params.id)
    return reply.status(204).send()
  })
}

import { FastifyInstance, RouteHandlerMethod } from 'fastify'
import * as tournamentController from '../controllers/tournament.controller'
import { authenticate, requireAdmin, requireTenant } from '../shared/http/auth'
import * as tournamentService from '../services/tournament.service'
import { tournamentCouponSchema, tournamentCouponUpdateSchema } from '../schemas/tournament.schema'

type CouponParams = { Params: { id: string; couponId: string } }

const admin = { preHandler: requireAdmin }

export async function tournamentRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)
  app.addHook('preHandler', requireTenant)

  app.get('/', tournamentController.list)
  app.get('/ranking', tournamentController.getPlayerRanking)
  app.post('/', admin, tournamentController.create as RouteHandlerMethod)
  app.get('/:id', tournamentController.getById as RouteHandlerMethod)
  app.put('/:id', admin, tournamentController.update as RouteHandlerMethod)
  app.patch('/:id/status', admin, tournamentController.updateStatus as RouteHandlerMethod)
  app.post('/:id/teams', admin, tournamentController.addTeam as RouteHandlerMethod)
  app.delete('/:id/teams/:teamId', admin, tournamentController.removeTeam as RouteHandlerMethod)
  app.patch('/:id/champion', admin, tournamentController.setChampion as RouteHandlerMethod)
  app.post('/:id/draw', admin, tournamentController.performDraw as RouteHandlerMethod)
  app.post('/:id/draw/pairs', admin, tournamentController.drawPairs as RouteHandlerMethod)
  app.post('/:id/draw/teams', admin, tournamentController.drawTeamGroups as RouteHandlerMethod)
  app.patch('/:id/bracket', admin, tournamentController.saveBracket as RouteHandlerMethod)
  app.patch('/:id/teams/:teamId/position', admin, tournamentController.updateTeamPosition as RouteHandlerMethod)

  // Cupons do torneio (desconto em R$ válido só no link de inscrição).
  app.get<{ Params: { id: string } }>('/:id/coupons', async (request, reply) => {
    return reply.send(await tournamentService.listCoupons(request.params.id))
  })
  app.post<{ Params: { id: string } }>('/:id/coupons', admin, async (request, reply) => {
    const input = tournamentCouponSchema.parse(request.body)
    return reply.status(201).send(await tournamentService.createCoupon(request.params.id, input))
  })
  app.patch<CouponParams>('/:id/coupons/:couponId', admin, async (request, reply) => {
    const { active } = tournamentCouponUpdateSchema.parse(request.body)
    return reply.send(await tournamentService.setCouponActive(request.params.id, request.params.couponId, active))
  })
  app.delete<CouponParams>('/:id/coupons/:couponId', admin, async (request, reply) => {
    await tournamentService.deleteCoupon(request.params.id, request.params.couponId)
    return reply.status(204).send()
  })
}

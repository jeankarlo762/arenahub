import { logger } from '../shared/config/logger'
import { FastifyRequest, FastifyReply } from 'fastify'
import * as courtService from '../services/court.service'
import { applyBandTemplateToNewCourt } from '../services/court-band.service'
import {
  createCourtSchema,
  updateCourtSchema,
  updateScheduleSchema,
  availabilityQuerySchema,
  courtFiltersSchema,
  createCourtPhotoSchema,
} from '../schemas/court.schema'

export async function list(request: FastifyRequest, reply: FastifyReply) {
  const filters = courtFiltersSchema.parse(request.query)
  return reply.send(await courtService.listCourts(filters))
}

export async function getById(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
  return reply.send(await courtService.getCourt(request.params.id))
}

export async function create(request: FastifyRequest, reply: FastifyReply) {
  const input = createCourtSchema.parse(request.body)
  const court = await courtService.createCourt(input)
  // Quadra nova já nasce com as faixas de horário da arena (best-effort: uma
  // falha aqui não desfaz a quadra, só fica sem faixas até alguém salvar).
  try {
    await applyBandTemplateToNewCourt(court.id)
  } catch (err) {
    logger.error({ err }, '[Court] Erro ao aplicar faixas na quadra nova')
  }
  return reply.status(201).send(court)
}

export async function update(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const input = updateCourtSchema.parse(request.body)
  return reply.send(await courtService.updateCourt(request.params.id, input))
}

export async function deactivate(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  return reply.send(await courtService.deactivateCourt(request.params.id))
}

export async function remove(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  await courtService.deleteCourt(request.params.id)
  return reply.status(204).send()
}

export async function getCurrentBooking(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  return reply.send(await courtService.getCurrentBooking(request.params.id))
}

export async function getOccupancy(_request: FastifyRequest, reply: FastifyReply) {
  return reply.send(await courtService.getCourtsOccupancy())
}

export async function getAvailability(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const { date } = availabilityQuerySchema.parse(request.query)
  return reply.send(await courtService.getCourtAvailability(request.params.id, date))
}

export async function getSchedule(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  return reply.send(await courtService.getCourtSchedule(request.params.id))
}

export async function updateSchedule(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const input = updateScheduleSchema.parse(request.body)
  return reply.send(await courtService.updateCourtSchedule(request.params.id, input))
}

export async function listPhotos(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  return reply.send(await courtService.listCourtPhotos(request.params.id))
}

export async function addPhoto(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const input = createCourtPhotoSchema.parse(request.body)
  return reply.status(201).send(await courtService.addCourtPhoto(request.params.id, input))
}

export async function deletePhoto(
  request: FastifyRequest<{ Params: { id: string; photoId: string } }>,
  reply: FastifyReply,
) {
  await courtService.deleteCourtPhoto(request.params.id, request.params.photoId)
  return reply.status(204).send()
}


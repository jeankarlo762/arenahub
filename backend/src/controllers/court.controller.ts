import { FastifyRequest, FastifyReply } from 'fastify'
import * as courtService from '../services/court.service'
import * as courtSlotPriceService from '../services/court-slot-price.service'
import {
  createCourtSchema,
  updateCourtSchema,
  updateScheduleSchema,
  availabilityQuerySchema,
  courtFiltersSchema,
  createCourtPhotoSchema,
} from '../schemas/court.schema'
import { upsertCourtSlotPriceSchema, deleteCourtSlotPriceSchema } from '../schemas/court-slot-price.schema'

export async function list(request: FastifyRequest, reply: FastifyReply) {
  const filters = courtFiltersSchema.parse(request.query)
  return reply.send(await courtService.listCourts(filters))
}

export async function getById(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
  return reply.send(await courtService.getCourt(request.params.id))
}

export async function create(request: FastifyRequest, reply: FastifyReply) {
  const input = createCourtSchema.parse(request.body)
  return reply.status(201).send(await courtService.createCourt(input))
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

export async function permanentDelete(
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

export async function listSlotPrices(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  return reply.send(await courtSlotPriceService.listCourtSlotPrices(request.params.id))
}

export async function upsertSlotPrice(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const input = upsertCourtSlotPriceSchema.parse(request.body)
  return reply.send(await courtSlotPriceService.upsertCourtSlotPrice(request.params.id, input.startTime, input.price))
}

export async function deleteSlotPrice(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const input = deleteCourtSlotPriceSchema.parse(request.body)
  return reply.send(await courtSlotPriceService.deleteCourtSlotPrice(request.params.id, input.startTime))
}

import { FastifyRequest, FastifyReply } from 'fastify'
import * as unitService from '../services/unit.service'
import { createUnitSchema, updateUnitSchema } from '../schemas/unit.schema'

export async function listUnits(_request: FastifyRequest, reply: FastifyReply) {
  return reply.send(await unitService.listUnits())
}

export async function createUnit(request: FastifyRequest, reply: FastifyReply) {
  const input = createUnitSchema.parse(request.body)
  return reply.status(201).send(await unitService.createUnit(input))
}

export async function updateUnit(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
  const input = updateUnitSchema.parse(request.body)
  return reply.send(await unitService.updateUnit(request.params.id, input))
}

export async function deleteUnit(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
  await unitService.deleteUnit(request.params.id)
  return reply.status(204).send()
}

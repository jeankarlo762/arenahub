import { FastifyRequest, FastifyReply } from 'fastify'
import * as landingPageService from '../services/landing-page.service'
import { exportLandingPageZip } from '../services/landing-page-export.service'
import { updateLandingPageSchema, addLandingPageAssetSchema } from '../schemas/landing-page.schema'

export async function get(_request: FastifyRequest, reply: FastifyReply) {
  return reply.send(await landingPageService.getLandingPageForAdmin())
}

export async function update(request: FastifyRequest, reply: FastifyReply) {
  const input = updateLandingPageSchema.parse(request.body)
  return reply.send(await landingPageService.updateLandingPageContent(input))
}

export async function publish(request: FastifyRequest, reply: FastifyReply) {
  const { published } = request.body as { published: boolean }
  return reply.send(await landingPageService.setPublished(!!published))
}

export async function addAsset(request: FastifyRequest, reply: FastifyReply) {
  const input = addLandingPageAssetSchema.parse(request.body)
  return reply.status(201).send(await landingPageService.addAsset(input))
}

export async function removeAsset(request: FastifyRequest<{ Params: { assetId: string } }>, reply: FastifyReply) {
  await landingPageService.removeAsset(request.params.assetId)
  return reply.status(204).send()
}

export async function getStats(_request: FastifyRequest, reply: FastifyReply) {
  return reply.send(await landingPageService.getLandingPageStats())
}

export async function exportProject(_request: FastifyRequest, reply: FastifyReply) {
  const { buffer, filename } = await exportLandingPageZip()
  return reply
    .header('Content-Type', 'application/zip')
    .header('Content-Disposition', `attachment; filename="${filename}"`)
    .send(buffer)
}

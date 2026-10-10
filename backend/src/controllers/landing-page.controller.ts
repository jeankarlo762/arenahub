import { FastifyRequest, FastifyReply } from 'fastify'
import * as landingPageService from '../services/landing-page.service'
import * as importService from '../services/landing-page-import.service'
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

export async function importProject(request: FastifyRequest, reply: FastifyReply) {
  const file = await request.file()
  if (!file) return reply.status(400).send({ message: 'Envie o arquivo .zip do projeto' })
  if (!file.filename.toLowerCase().endsWith('.zip')) {
    return reply.status(400).send({ message: 'O projeto precisa ser um arquivo .zip' })
  }
  const buffer = await file.toBuffer()
  if (file.file.truncated) {
    return reply.status(400).send({ message: `Zip muito grande (máximo ${importService.MAX_ZIP_BYTES / 1024 / 1024} MB)` })
  }
  await importService.importProject(buffer, file.filename)
  return reply.status(201).send(await landingPageService.getLandingPageForAdmin())
}

export async function removeImportedProject(_request: FastifyRequest, reply: FastifyReply) {
  await importService.removeImportedProject()
  return reply.send(await landingPageService.getLandingPageForAdmin())
}

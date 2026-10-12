import { FastifyRequest, FastifyReply } from 'fastify'
import * as landingPageService from '../services/landing-page.service'
import { exportLandingPageZip } from '../services/landing-page-export.service'
import {
  importSite as importSiteFile, setLandingMode, removeImportedSite, createPreviewPath, MAX_UPLOAD_BYTES,
} from '../services/landing-site-import.service'
import { updateLandingPageSchema, addLandingPageAssetSchema, setLandingModeSchema } from '../schemas/landing-page.schema'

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

export async function importSite(request: FastifyRequest, reply: FastifyReply) {
  if (!request.isMultipart()) {
    return reply.status(400).send({ error: true, message: 'Envie o arquivo como multipart/form-data', code: 'BAD_REQUEST' })
  }
  const upload = await request.file({ limits: { fileSize: MAX_UPLOAD_BYTES } })
  if (!upload) {
    return reply.status(400).send({ error: true, message: 'Nenhum arquivo enviado', code: 'BAD_REQUEST' })
  }
  let buffer: Buffer
  try {
    buffer = await upload.toBuffer()
  } catch (err) {
    // O multipart interrompe o upload acima do limite com FST_REQ_FILE_TOO_LARGE (413), que o errorHandler trataria como 500.
    if ((err as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') {
      return reply.status(400).send({ error: true, message: `Arquivo muito grande (máximo ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MB)`, code: 'BAD_REQUEST' })
    }
    throw err
  }
  return reply.status(201).send(await importSiteFile(upload.filename, buffer))
}

export async function setMode(request: FastifyRequest, reply: FastifyReply) {
  const { mode } = setLandingModeSchema.parse(request.body)
  return reply.send(await setLandingMode(mode))
}

export async function removeImport(_request: FastifyRequest, reply: FastifyReply) {
  return reply.send(await removeImportedSite())
}

export async function createPreview(_request: FastifyRequest, reply: FastifyReply) {
  return reply.send({ path: createPreviewPath() })
}

export async function exportProject(_request: FastifyRequest, reply: FastifyReply) {
  const { buffer, filename } = await exportLandingPageZip()
  return reply
    .header('Content-Type', 'application/zip')
    .header('Content-Disposition', `attachment; filename="${filename}"`)
    .send(buffer)
}

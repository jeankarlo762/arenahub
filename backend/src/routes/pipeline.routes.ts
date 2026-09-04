import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { z } from 'zod'
import multipart from '@fastify/multipart'
import ExcelJS from 'exceljs'
import { parse as parseCsv } from 'csv-parse/sync'
import { authenticate, requireSuperAdmin } from '../middlewares/auth'
import { prisma } from '../config/database'
import * as pipelineService from '../services/pipeline.service'
import * as contractService from '../services/contract.service'
import * as provisioningService from '../services/pipeline-provisioning.service'
import * as stageConfigService from '../services/pipeline-stage-config.service'
import {
  createLeadSchema,
  updateLeadSchema,
  stageChangeSchema,
  scheduleDeliverySchema,
  followUpSchema,
  provisionSchema,
  createStageConfigSchema,
  updateStageColorSchema,
  reorderStageConfigSchema,
} from '../schemas/pipeline.schema'

const MAX_IMPORT_ROWS = 5000

// Alias de cabeçalho (case-insensitive) — planilhas brasileiras variam muito
// no nome das colunas ("Nome", "Primeiro Nome", "Celular", "WhatsApp"...).
const HEADER_ALIASES: Record<string, 'firstName' | 'lastName' | 'phone'> = {
  nome: 'firstName',
  'primeiro nome': 'firstName',
  'nome completo': 'firstName',
  'first name': 'firstName',
  sobrenome: 'lastName',
  'último nome': 'lastName',
  'ultimo nome': 'lastName',
  'last name': 'lastName',
  telefone: 'phone',
  celular: 'phone',
  whatsapp: 'phone',
  fone: 'phone',
}

interface ParsedRow {
  firstName: string
  lastName: string
  phone?: string
  warnings: string[]
}

function rowsFromAoa(aoa: unknown[][]): { rows: ParsedRow[]; totalRows: number; truncated: boolean } {
  if (aoa.length === 0) return { rows: [], totalRows: 0, truncated: false }
  const [headerRow, ...dataRows] = aoa
  const columns = headerRow.map((h) => {
    const key = String(h ?? '').trim().toLowerCase()
    return HEADER_ALIASES[key]
  })

  const nonEmptyRows = dataRows.filter((row) => row.some((cell) => String(cell ?? '').trim() !== ''))

  const rows = nonEmptyRows
    .slice(0, MAX_IMPORT_ROWS)
    .map((row) => {
      const rec: Partial<Record<'firstName' | 'lastName' | 'phone', string>> = {}
      columns.forEach((field, idx) => {
        if (!field) return
        const raw = String(row[idx] ?? '').trim()
        if (raw) rec[field] = raw
      })

      const warnings: string[] = []
      let firstName = rec.firstName ?? ''
      let lastName = rec.lastName ?? ''
      if (!lastName && firstName.includes(' ')) {
        // Coluna única "Nome Completo" — separa no último espaço.
        const idx = firstName.lastIndexOf(' ')
        lastName = firstName.slice(idx + 1)
        firstName = firstName.slice(0, idx)
      }
      if (!lastName) warnings.push('Sobrenome não encontrado')
      if (!firstName) warnings.push('Nome não encontrado')

      return { firstName, lastName: lastName || '—', phone: rec.phone, warnings }
    })

  return { rows, totalRows: nonEmptyRows.length, truncated: nonEmptyRows.length > MAX_IMPORT_ROWS }
}

export async function pipelineRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)
  app.addHook('preHandler', requireSuperAdmin)

  await app.register(multipart, { limits: { fileSize: 8 * 1024 * 1024 } })

  // ---------- Leads ----------
  app.get('/leads', async (req: FastifyRequest<{ Querystring: { includeArchived?: string } }>, reply: FastifyReply) => {
    return reply.send(await pipelineService.listLeads(req.query.includeArchived === 'true'))
  })

  app.get<{ Params: { id: string } }>('/leads/:id', async (req, reply: FastifyReply) => {
    return reply.send(await pipelineService.getLead(req.params.id))
  })

  app.post('/leads', async (req: FastifyRequest, reply: FastifyReply) => {
    const input = createLeadSchema.parse(req.body)
    const lead = await pipelineService.createLead(input, req.user.id)
    return reply.status(201).send(lead)
  })

  app.patch<{ Params: { id: string } }>('/leads/:id', async (req, reply: FastifyReply) => {
    const input = updateLeadSchema.parse(req.body)
    return reply.send(await pipelineService.updateLead(req.params.id, input))
  })

  app.delete<{ Params: { id: string } }>('/leads/:id', async (req, reply: FastifyReply) => {
    await pipelineService.deleteLead(req.params.id)
    return reply.status(204).send()
  })

  app.post<{ Params: { id: string } }>('/leads/:id/archive', async (req, reply: FastifyReply) => {
    const { archived } = z.object({ archived: z.boolean().default(true) }).parse(req.body ?? {})
    return reply.send(await pipelineService.archiveLead(req.params.id, archived))
  })

  app.patch<{ Params: { id: string } }>('/leads/:id/stage', async (req, reply: FastifyReply) => {
    const { stage } = stageChangeSchema.parse(req.body)
    return reply.send(await pipelineService.changeStage(req.params.id, stage))
  })

  // ---------- Contrato (cria e vincula; envio/PDF reaproveitam /superadmin/contracts) ----------
  app.post<{ Params: { id: string } }>('/leads/:id/contract', async (req, reply: FastifyReply) => {
    const lead = await pipelineService.getLead(req.params.id)
    if (lead.contractId) {
      return reply.status(409).send({ error: true, message: 'Lead já tem um contrato vinculado', code: 'CONFLICT' })
    }
    const { contract, updated } = await prisma.$transaction(async (tx) => {
      const contract = await contractService.createContract({
        clientName: lead.contactName,
        clientDocument: lead.document,
        clientEmail: lead.email,
        clientPhone: lead.phone,
        clientAddress: lead.address,
        monthlyValue: Number(lead.mrrValue),
      }, req.user.id, tx)
      const updated = await pipelineService.linkContract(req.params.id, contract.id, tx)
      return { contract, updated }
    })
    return reply.status(201).send({ lead: updated, contract })
  })

  // ---------- Ficha técnica / Validação ----------
  app.post<{ Params: { id: string } }>('/leads/:id/mark-briefing-sent', async (req, reply: FastifyReply) => {
    return reply.send(await pipelineService.markBriefingSent(req.params.id))
  })

  app.post<{ Params: { id: string } }>('/leads/:id/auto-configurar', async (req, reply: FastifyReply) => {
    return reply.send(await provisioningService.autoConfigure(req.params.id))
  })

  app.post<{ Params: { id: string } }>('/leads/:id/mark-validated', async (req, reply: FastifyReply) => {
    return reply.send(await pipelineService.markValidated(req.params.id))
  })

  // ---------- Entrega ----------
  app.get('/deliveries', async (req: FastifyRequest<{ Querystring: { from?: string; to?: string } }>, reply: FastifyReply) => {
    const from = req.query.from ? new Date(req.query.from) : new Date()
    const to = req.query.to ? new Date(req.query.to) : new Date(from.getTime() + 31 * 24 * 60 * 60 * 1000)
    return reply.send(await pipelineService.listScheduledDeliveries(from, to))
  })

  app.post<{ Params: { id: string } }>('/leads/:id/schedule-delivery', async (req, reply: FastifyReply) => {
    const { scheduledDeliveryAt, deliveryMeetLink } = scheduleDeliverySchema.parse(req.body)
    return reply.send(await pipelineService.scheduleDelivery(req.params.id, scheduledDeliveryAt, deliveryMeetLink))
  })

  app.post<{ Params: { id: string } }>('/leads/:id/mark-delivered', async (req, reply: FastifyReply) => {
    return reply.send(await pipelineService.markDelivered(req.params.id))
  })

  app.patch<{ Params: { id: string } }>('/leads/:id/followup', async (req, reply: FastifyReply) => {
    const { milestone, done } = followUpSchema.parse(req.body)
    return reply.send(await pipelineService.toggleFollowUp(req.params.id, milestone, done))
  })

  // ---------- Configuração das colunas do Pipeline ----------
  app.get('/stages', async (_req, reply: FastifyReply) => {
    return reply.send(await stageConfigService.listStageConfigs())
  })

  app.post('/stages', async (req: FastifyRequest, reply: FastifyReply) => {
    const { label, color } = createStageConfigSchema.parse(req.body)
    return reply.status(201).send(await stageConfigService.createCustomStage(label, color))
  })

  app.patch<{ Params: { key: string } }>('/stages/:key/color', async (req, reply: FastifyReply) => {
    const { color } = updateStageColorSchema.parse(req.body)
    return reply.send(await stageConfigService.setBuiltInColor(req.params.key, color))
  })

  app.delete<{ Params: { key: string } }>('/stages/:key', async (req, reply: FastifyReply) => {
    return reply.send(await stageConfigService.deleteCustomStage(req.params.key))
  })

  app.post('/stages/reorder', async (req: FastifyRequest, reply: FastifyReply) => {
    const { stageKeys } = reorderStageConfigSchema.parse(req.body)
    return reply.send(await stageConfigService.reorderCustomStages(stageKeys))
  })

  // ---------- Cadastro -> cria o tenant (antes da configuração técnica) ----------
  app.post<{ Params: { id: string } }>('/leads/:id/create-tenant', async (req, reply: FastifyReply) => {
    return reply.status(201).send(await provisioningService.createTenantFromLead(req.params.id))
  })

  // ---------- Configuração (provisionamento) ----------
  app.post<{ Params: { id: string } }>('/leads/:id/provision', async (req, reply: FastifyReply) => {
    const input = provisionSchema.parse(req.body)
    return reply.send(await provisioningService.provisionTenant(req.params.id, input))
  })

  // Parse de planilha (.csv/.xlsx) pra prévia — nada é persistido aqui.
  app.post('/import-preview', async (req: FastifyRequest, reply: FastifyReply) => {
    const file = await req.file()
    if (!file) {
      return reply.status(400).send({ error: true, message: 'Nenhum arquivo enviado', code: 'BAD_REQUEST' })
    }
    const buffer = await file.toBuffer()
    const isCsv = /\.csv$/i.test(file.filename) || file.mimetype === 'text/csv'

    let aoa: unknown[][] = []
    try {
      if (isCsv) {
        aoa = parseCsv(buffer, { skip_empty_lines: true, bom: true }) as unknown[][]
      } else {
        const workbook = new ExcelJS.Workbook()
        await workbook.xlsx.load(buffer as unknown as ArrayBuffer)
        const sheet = workbook.worksheets[0]
        if (!sheet) {
          return reply.status(400).send({ error: true, message: 'Planilha vazia', code: 'BAD_REQUEST' })
        }
        sheet.eachRow((row) => {
          // ExcelJS row.values is 1-indexed with a leading empty slot.
          aoa.push((row.values as unknown[]).slice(1).map((v) => (v && typeof v === 'object' && 'text' in (v as object) ? (v as { text: string }).text : v)))
        })
      }
    } catch {
      return reply.status(400).send({ error: true, message: 'Arquivo inválido — envie um .csv ou .xlsx', code: 'BAD_REQUEST' })
    }

    return reply.send(rowsFromAoa(aoa))
  })
}

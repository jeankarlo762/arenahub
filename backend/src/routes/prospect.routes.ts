import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import multipart from '@fastify/multipart'
import ExcelJS from 'exceljs'
import { parse as parseCsv } from 'csv-parse/sync'
import { authenticate, requireSuperAdmin } from '../middlewares/auth'
import * as prospectService from '../services/prospect.service'
import {
  createProspectSchema, updateProspectSchema, updateProspectStatusSchema, listProspectsQuerySchema,
  importProspectsSchema,
} from '../schemas/prospect.schema'

const MAX_IMPORT_ROWS = 5000

type ProspectField =
  | 'arenaName' | 'state' | 'city' | 'address' | 'contactName' | 'whatsapp'
  | 'instagram' | 'website' | 'googleMapsUrl' | 'sports' | 'courtsInfo' | 'currentSystem'

// Alias de cabeçalho (case-insensitive) — planilhas de prospecção variam
// muito no nome das colunas. Mesmo padrão de pipeline.routes.ts.
const HEADER_ALIASES: Record<string, ProspectField> = {
  'nome da arena': 'arenaName', arena: 'arenaName', nome: 'arenaName',
  estado: 'state', uf: 'state',
  cidade: 'city',
  endereço: 'address', endereco: 'address',
  contato: 'contactName', 'nome do contato': 'contactName', responsável: 'contactName', responsavel: 'contactName',
  whatsapp: 'whatsapp', telefone: 'whatsapp', celular: 'whatsapp', fone: 'whatsapp',
  instagram: 'instagram',
  site: 'website', website: 'website',
  'google maps': 'googleMapsUrl', maps: 'googleMapsUrl', 'link do maps': 'googleMapsUrl',
  esportes: 'sports', modalidades: 'sports',
  quadras: 'courtsInfo', 'info quadras': 'courtsInfo', 'informações das quadras': 'courtsInfo',
  'sistema atual': 'currentSystem', sistema: 'currentSystem',
}

interface ParsedProspectRow {
  arenaName: string
  state: string | null
  city: string | null
  address: string | null
  contactName: string | null
  whatsapp: string
  instagram: string | null
  website: string | null
  googleMapsUrl: string | null
  sports: string | null
  courtsInfo: string | null
  currentSystem: string | null
  warnings: string[]
}

function rowsFromAoa(aoa: unknown[][]): { rows: ParsedProspectRow[]; totalRows: number; truncated: boolean } {
  if (aoa.length === 0) return { rows: [], totalRows: 0, truncated: false }
  const [headerRow, ...dataRows] = aoa
  const columns = headerRow.map((h) => {
    const key = String(h ?? '').trim().toLowerCase()
    return HEADER_ALIASES[key]
  })

  const nonEmptyRows = dataRows.filter((row) => row.some((cell) => String(cell ?? '').trim() !== ''))

  const rows = nonEmptyRows.slice(0, MAX_IMPORT_ROWS).map((row) => {
    const rec: Partial<Record<ProspectField, string>> = {}
    columns.forEach((field, idx) => {
      if (!field) return
      const raw = String(row[idx] ?? '').trim()
      if (raw) rec[field] = raw
    })

    const warnings: string[] = []
    if (!rec.arenaName) warnings.push('Nome da arena não encontrado')
    if (!rec.whatsapp) warnings.push('WhatsApp não encontrado')

    return {
      arenaName: rec.arenaName ?? '',
      state: rec.state ?? null,
      city: rec.city ?? null,
      address: rec.address ?? null,
      contactName: rec.contactName ?? null,
      whatsapp: rec.whatsapp ?? '',
      instagram: rec.instagram ?? null,
      website: rec.website ?? null,
      googleMapsUrl: rec.googleMapsUrl ?? null,
      sports: rec.sports ?? null,
      courtsInfo: rec.courtsInfo ?? null,
      currentSystem: rec.currentSystem ?? null,
      warnings,
    }
  })

  return { rows, totalRows: nonEmptyRows.length, truncated: nonEmptyRows.length > MAX_IMPORT_ROWS }
}

export async function prospectRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)
  app.addHook('preHandler', requireSuperAdmin)

  await app.register(multipart, { limits: { fileSize: 8 * 1024 * 1024 } })

  app.get('/', async (req: FastifyRequest, reply: FastifyReply) => {
    const filters = listProspectsQuerySchema.parse(req.query)
    return reply.send(await prospectService.listProspects(filters))
  })

  app.post('/', async (req: FastifyRequest, reply: FastifyReply) => {
    const input = createProspectSchema.parse(req.body)
    return reply.status(201).send(await prospectService.createProspect(input))
  })

  app.patch<{ Params: { id: string } }>('/:id', async (req, reply: FastifyReply) => {
    const input = updateProspectSchema.parse(req.body)
    return reply.send(await prospectService.updateProspect(req.params.id, input))
  })

  app.patch<{ Params: { id: string } }>('/:id/status', async (req, reply: FastifyReply) => {
    const { status } = updateProspectStatusSchema.parse(req.body)
    return reply.send(await prospectService.updateProspectStatus(req.params.id, status))
  })

  app.delete<{ Params: { id: string } }>('/:id', async (req, reply: FastifyReply) => {
    await prospectService.deleteProspect(req.params.id)
    return reply.status(204).send()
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

  // Confirma a importação: cria os Prospects a partir das linhas já revisadas
  // pelo usuário na prévia — pula duplicados por WhatsApp.
  app.post('/import', async (req: FastifyRequest, reply: FastifyReply) => {
    const input = importProspectsSchema.parse(req.body)
    return reply.send(await prospectService.importProspects(input))
  })
}

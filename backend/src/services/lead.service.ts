import ExcelJS from 'exceljs'
import { prisma } from '../config/database'
import { parseCidades, searchPlaces, PlaceResult } from './places.service'
import { classifySite } from './site-classifier.service'
import type { ImportLeadsInput } from '../schemas/lead.schema'

function httpError(statusCode: number, message: string) {
  return Object.assign(new Error(message), { statusCode })
}

const MAX_CIDADES = 10
const CLASSIFY_CONCURRENCY = 5

// Mais forte (mais chance de precisar de site) primeiro.
const SITE_RANK: Record<string, number> = { sem_nada: 0, redireciona_rede: 1, so_link_rede: 2, site_proprio: 3 }

// ── Nichos ─────────────────────────────────────────────────────────────

export async function listNichos() {
  return prisma.nicho.findMany({ orderBy: { createdAt: 'asc' } })
}

export async function createNicho(nome: string) {
  const exists = await prisma.nicho.findUnique({ where: { nome } })
  if (exists) throw httpError(409, 'Já existe uma aba com esse nome')
  return prisma.nicho.create({ data: { nome } })
}

export async function deleteNicho(id: string) {
  const nicho = await prisma.nicho.findUnique({ where: { id }, select: { id: true } })
  if (!nicho) throw httpError(404, 'Aba não encontrada')
  await prisma.nicho.delete({ where: { id } }) // leads saem junto (onDelete: Cascade)
}

// ── Leads ──────────────────────────────────────────────────────────────

interface LeadFilters {
  nichoId: string
  statusSite?: string
  status?: string
  cidade?: string
  avaliacaoMin?: number
  numAvaliacoesMin?: number
  numAvaliacoesMax?: number
}

// Cidades distintas que têm lead (de um nicho ou de todos) — alimenta os filtros por cidade.
export async function listCidades(nichoId?: string) {
  const rows = await prisma.prospect.findMany({
    where: { city: { not: null }, ...(nichoId ? { nichoId } : {}) },
    select: { city: true },
    distinct: ['city'],
    orderBy: { city: 'asc' },
  })
  return rows.map((r) => r.city as string)
}

// Ordem da tabela de Prospecção: mais chance de precisar de site primeiro, depois nota e nº de avaliações.
export function compareLeads(
  a: { statusSite: string; avaliacao: number | null; numAvaliacoes: number | null },
  b: { statusSite: string; avaliacao: number | null; numAvaliacoes: number | null },
): number {
  return (
    (SITE_RANK[a.statusSite] ?? 9) - (SITE_RANK[b.statusSite] ?? 9) ||
    (b.avaliacao ?? 0) - (a.avaliacao ?? 0) ||
    (b.numAvaliacoes ?? 0) - (a.numAvaliacoes ?? 0)
  )
}

export async function listLeads(filters: LeadFilters) {
  const leads = await prisma.prospect.findMany({
    where: {
      nichoId: filters.nichoId,
      statusSite: filters.statusSite,
      status: filters.status,
      city: filters.cidade,
      ...(filters.avaliacaoMin != null ? { avaliacao: { gte: filters.avaliacaoMin } } : {}),
      ...(filters.numAvaliacoesMin != null || filters.numAvaliacoesMax != null
        ? { numAvaliacoes: { gte: filters.numAvaliacoesMin, lte: filters.numAvaliacoesMax } }
        : {}),
    },
  })
  return leads.sort(compareLeads)
}

// Exclui leads em lote. Destinatários de campanhas já criadas não são afetados
// (CampaignRecipient guarda nome/telefone próprios; o vínculo só vira null).
export async function deleteLeads(ids: string[]) {
  const { count } = await prisma.prospect.deleteMany({ where: { id: { in: ids } } })
  return { deleted: count }
}

export async function updateLeadStatus(id: string, status: string) {
  const lead = await prisma.prospect.findUnique({ where: { id }, select: { id: true } })
  if (!lead) throw httpError(404, 'Lead não encontrado')
  return prisma.prospect.update({ where: { id }, data: { status } })
}

const SITE_LABEL: Record<string, string> = {
  sem_nada: 'Sem nada',
  redireciona_rede: 'Redireciona p/ rede',
  so_link_rede: 'Só link de rede',
  site_proprio: 'Site próprio',
}
const CONTATO_LABEL: Record<string, string> = {
  nao_contatado: 'Não contatado', contato_1: 'Contato 1', contato_2: 'Contato 2', contato_3: 'Contato 3', sem_retorno: 'Sem retorno',
  negociando: 'Negociando', fechado: 'Fechado', recusado: 'Recusado',
}

const EXPORT_HEADERS = [
  'Nome', 'Cidade', 'Estado', 'Endereço', 'WhatsApp', 'Instagram', 'Site', 'Situação do site',
  'Avaliação', 'Nº de avaliações', 'Google Maps', 'Status de contato',
]

// Neutraliza fórmulas (=, +, -, @) ao abrir no Excel — mesmo padrão do CSV de Bookings.
function safeCell(value: string): string {
  return /^[=+\-@]/.test(value) ? `'${value}` : value
}

// Exporta os leads de uma aba (respeitando os filtros da tela) em CSV ou XLSX.
export async function exportLeads(filters: LeadFilters, format: 'csv' | 'xlsx') {
  const nicho = await prisma.nicho.findUnique({ where: { id: filters.nichoId }, select: { nome: true } })
  if (!nicho) throw httpError(404, 'Aba não encontrada')

  const leads = await listLeads(filters)
  const rows: (string | number)[][] = leads.map((l) => [
    safeCell(l.arenaName),
    safeCell(l.city ?? ''),
    l.state ?? '',
    safeCell(l.address ?? ''),
    safeCell(l.whatsapp ?? ''),
    safeCell(l.instagram ?? ''),
    safeCell(l.website ?? ''),
    SITE_LABEL[l.statusSite] ?? l.statusSite,
    l.avaliacao ?? '',
    l.numAvaliacoes ?? '',
    l.googleMapsUrl ?? '',
    CONTATO_LABEL[l.status] ?? l.status,
  ])

  const slug = nicho.nome.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'leads'
  const filename = `leads-${slug}.${format}`

  if (format === 'csv') {
    const csv = [EXPORT_HEADERS, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\r\n')
    return { filename, contentType: 'text/csv; charset=utf-8', body: Buffer.from('﻿' + csv, 'utf-8') }
  }

  const workbook = new ExcelJS.Workbook()
  // Nome da aba do Excel: máx. 31 caracteres e sem \ / ? * [ ] :
  const sheet = workbook.addWorksheet(nicho.nome.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Leads')
  sheet.addRow(EXPORT_HEADERS).font = { bold: true }
  rows.forEach((r) => sheet.addRow(r))
  sheet.columns.forEach((col, i) => {
    const longest = Math.max(EXPORT_HEADERS[i].length, ...rows.map((r) => String(r[i]).length))
    col.width = Math.min(Math.max(longest + 2, 10), 50)
  })
  sheet.views = [{ state: 'frozen', ySplit: 1 }]
  const body = Buffer.from(await workbook.xlsx.writeBuffer())
  return { filename, contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', body }
}

async function mapWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++
        results[i] = await fn(items[i])
      }
    }),
  )
  return results
}

// "Tubarão - SC" → { city: 'Tubarão', state: 'SC' }
function splitCidade(cidade: string) {
  const m = cidade.match(/^(.*?)\s*[-/]\s*([A-Za-z]{2})$/)
  return m ? { city: m[1].trim(), state: m[2].toUpperCase() } : { city: cidade, state: null }
}

export async function buscarLeads(nichoId: string, cidadesInput: string) {
  const nicho = await prisma.nicho.findUnique({ where: { id: nichoId } })
  if (!nicho) throw httpError(404, 'Aba não encontrada')

  const cidades = parseCidades(cidadesInput)
  if (cidades.length === 0) throw httpError(400, 'Informe ao menos uma cidade')
  if (cidades.length > MAX_CIDADES) throw httpError(400, `Máximo de ${MAX_CIDADES} cidades por busca`)

  const found = new Map<string, PlaceResult & { city: string; state: string | null }>()
  for (const cidade of cidades) {
    const places = await searchPlaces(nicho.nome, cidade)
    for (const p of places) if (!found.has(p.placeId)) found.set(p.placeId, { ...p, ...splitCidade(cidade) })
  }

  // Deduplica por placeId contra o banco inteiro (qualquer aba).
  const existing = await prisma.prospect.findMany({
    where: { placeId: { in: [...found.keys()] } },
    select: { placeId: true },
  })
  const existingIds = new Set(existing.map((e) => e.placeId))
  const fresh = [...found.values()].filter((p) => !existingIds.has(p.placeId))

  const classified = await mapWithConcurrency(fresh, CLASSIFY_CONCURRENCY, async (p) => ({
    p,
    ...(await classifySite(p.website)),
  }))

  const created = await prisma.prospect.createMany({
    skipDuplicates: true,
    data: classified.map(({ p, statusSite, destinoReal }) => ({
      placeId: p.placeId,
      nichoId,
      arenaName: p.nome,
      address: p.endereco,
      whatsapp: p.telefone,
      website: p.website,
      destinoReal,
      statusSite,
      avaliacao: p.avaliacao,
      numAvaliacoes: p.numAvaliacoes,
      city: p.city,
      state: p.state,
    })),
  })

  return { cidades, encontrados: found.size, novos: created.count, duplicados: found.size - created.count }
}

// Só dígitos, pra comparar números digitados de formas diferentes (com/sem
// +55, espaços, traço) — mesmo padrão de client.service.ts normalizePhone.
function normalizePhone(v: string): string {
  return v.replace(/\D/g, '')
}

// Cria em lote a partir da prévia de importação (planilha) dentro de uma aba —
// pula linhas cujo WhatsApp (normalizado) já existe na base, tanto contra
// leads já cadastrados quanto entre linhas repetidas na própria planilha.
export async function importLeads(input: ImportLeadsInput) {
  const nicho = await prisma.nicho.findUnique({ where: { id: input.nichoId }, select: { id: true } })
  if (!nicho) throw httpError(404, 'Aba não encontrada')

  const existing = await prisma.prospect.findMany({ where: { whatsapp: { not: null } }, select: { whatsapp: true } })
  const seen = new Set(existing.map((p) => normalizePhone(p.whatsapp as string)))

  const toCreate: ImportLeadsInput['rows'] = []
  let skipped = 0
  for (const row of input.rows) {
    const key = normalizePhone(row.whatsapp)
    if (!key || seen.has(key)) {
      skipped += 1
      continue
    }
    seen.add(key)
    toCreate.push(row)
  }

  const classified = await mapWithConcurrency(toCreate, CLASSIFY_CONCURRENCY, async (row) => ({
    row,
    ...(await classifySite(row.website)),
  }))
  if (classified.length > 0) {
    await prisma.prospect.createMany({
      data: classified.map(({ row, statusSite, destinoReal }) => ({ ...row, nichoId: input.nichoId, statusSite, destinoReal })),
    })
  }
  return { created: classified.length, skipped }
}

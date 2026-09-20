import { prisma } from '../config/database'
import { parseCidades, searchPlaces, PlaceResult } from './places.service'
import { classifySite } from './site-classifier.service'
import { env } from '../config/env'
import type { ImportLeadsInput } from '../schemas/lead.schema'

function httpError(statusCode: number, message: string) {
  return Object.assign(new Error(message), { statusCode })
}

const MAX_CIDADES = 10
const CLASSIFY_CONCURRENCY = 5
const COTA_MENSAL = 5000
const DIAS_BUSCA_REPETIDA = 7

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

// Mais forte primeiro; dentro do mesmo grupo de site, maior avaliação e depois
// mais avaliações. Vale pra listagem e pro CSV.
function sortLeads<T extends { statusSite: string; avaliacao: number | null; numAvaliacoes: number | null }>(leads: T[]): T[] {
  return leads.sort(
    (a, b) =>
      (SITE_RANK[a.statusSite] ?? 9) - (SITE_RANK[b.statusSite] ?? 9) ||
      (b.avaliacao ?? 0) - (a.avaliacao ?? 0) ||
      (b.numAvaliacoes ?? 0) - (a.numAvaliacoes ?? 0),
  )
}

export async function listLeads(filters: { nichoId: string; statusSite?: string; status?: string }) {
  const leads = await prisma.prospect.findMany({
    where: { nichoId: filters.nichoId, statusSite: filters.statusSite, status: filters.status },
  })
  return sortLeads(leads)
}

export async function updateLead(id: string, data: { status?: string; notes?: string | null; responsavel?: string | null }) {
  const lead = await prisma.prospect.findUnique({ where: { id }, select: { id: true } })
  if (!lead) throw httpError(404, 'Lead não encontrado')
  const notes = data.notes === undefined ? undefined : data.notes?.trim() || null
  return prisma.prospect.update({ where: { id }, data: { ...data, notes } })
}

export async function bulkUpdateStatus(ids: string[], status: string) {
  const r = await prisma.$transaction(async (tx) => tx.prospect.updateMany({ where: { id: { in: ids } }, data: { status } }))
  return { updated: r.count }
}

export async function bulkUpdateResponsavel(ids: string[], responsavel: string | null) {
  const r = await prisma.$transaction(async (tx) => tx.prospect.updateMany({ where: { id: { in: ids } }, data: { responsavel } }))
  return { updated: r.count }
}

// ── Cota e log de buscas ───────────────────────────────────────────────

export async function getQuota() {
  const now = new Date()
  const inicioMes = new Date(now.getFullYear(), now.getMonth(), 1)
  const agg = await prisma.buscaLog.aggregate({ _sum: { numChamadas: true }, where: { criadoEm: { gte: inicioMes }, mock: false } })
  return { usadas: agg._sum.numChamadas ?? 0, limite: COTA_MENSAL }
}

// Cidades (da lista digitada) já buscadas nesse nicho nos últimos 7 dias.
export async function buscasRecentes(nichoId: string, cidadesInput: string) {
  const cidades = parseCidades(cidadesInput)
  const desde = new Date(Date.now() - DIAS_BUSCA_REPETIDA * 24 * 60 * 60 * 1000)
  const logs = await prisma.buscaLog.findMany({
    where: { nichoId, cidade: { in: cidades }, criadoEm: { gte: desde } },
    orderBy: { criadoEm: 'desc' },
  })
  const ultima = new Map<string, Date>()
  for (const l of logs) if (!ultima.has(l.cidade)) ultima.set(l.cidade, l.criadoEm)
  return [...ultima].map(([cidade, quando]) => ({
    cidade,
    diasAtras: Math.floor((Date.now() - quando.getTime()) / (24 * 60 * 60 * 1000)),
  }))
}

// ── Exportação CSV ─────────────────────────────────────────────────────

const SITE_LABEL: Record<string, string> = {
  sem_nada: 'Sem site', redireciona_rede: 'Redireciona p/ rede', so_link_rede: 'Só link de rede', site_proprio: 'Site próprio',
}
const CONTATO_LABEL: Record<string, string> = {
  nao_contatado: 'Não contatado', contatado: 'Contatado', negociando: 'Negociando', fechado: 'Fechado', recusado: 'Recusado',
}

function csvCell(v: unknown): string {
  let s = v == null ? '' : String(v)
  if (/^[=@]|^[+-](?!\d)/.test(s)) s = `'${s}` // evita fórmula no Excel
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export async function exportLeadsCsv(filters: { nichoId?: string; statusSite?: string; status?: string; responsavel?: string }) {
  const leads = await prisma.prospect.findMany({
    where: { nichoId: filters.nichoId, statusSite: filters.statusSite, status: filters.status, responsavel: filters.responsavel },
    include: { nicho: { select: { nome: true } } },
  })
  const header = ['Nicho', 'Negócio', 'Endereço', 'Cidade', 'Estado', 'Telefone', 'Site', 'Destino real', 'Instagram', 'Situação do site', 'Status de contato', 'Avaliação', 'Nº avaliações', 'Responsável', 'Notas']
  const lines = sortLeads(leads).map((l) =>
    [
      l.nicho?.nome, l.arenaName, l.address, l.city, l.state, l.whatsapp, l.website, l.destinoReal, l.instagram,
      SITE_LABEL[l.statusSite] ?? l.statusSite, CONTATO_LABEL[l.status] ?? l.status, l.avaliacao, l.numAvaliacoes, l.responsavel, l.notes,
    ].map(csvCell).join(','),
  )
  return '\uFEFF' + [header.join(','), ...lines].join('\r\n')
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
    await prisma.buscaLog.create({ data: { nichoId, cidade, numChamadas: 1, mock: env.PLACES_MOCK === 'true' } })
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
    data: classified.map(({ p, statusSite, destinoReal, instagram }) => ({
      placeId: p.placeId,
      nichoId,
      arenaName: p.nome,
      address: p.endereco,
      whatsapp: p.telefone,
      website: p.website,
      destinoReal,
      instagram,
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
      data: classified.map(({ row, statusSite, destinoReal, instagram }) => ({
        ...row,
        nichoId: input.nichoId,
        statusSite,
        destinoReal,
        instagram: instagram ?? row.instagram ?? null,
      })),
    })
  }
  return { created: classified.length, skipped }
}

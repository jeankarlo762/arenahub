import ExcelJS from 'exceljs'
import { prisma } from '../config/database'
import { parseCidades, searchPlaces, FIELD_MASK, PlaceResult } from './places.service'
import { enqueueManySiteClassify, enqueueSiteClassify } from './site-classify-queue.service'
import { env } from '../config/env'
import { syncOwnerGroups, ownerGroupSize, withOwnerGroups } from './owner-group.service'
import { parsePhone } from './phone.service'
import { isSearchConfigured } from './search-enrich.service'
import { checkSiteHealth, parseSiteUrl } from './site-health.service'
import { extractInstagramHandle } from './site-kind.service'
import { computeLeadScore } from './lead-score.service'
import type { ImportLeadsInput } from '../schemas/lead.schema'

// Campos de telefone de um lead do Places: E.164 é a fonte principal (internacional primeiro).
export function phoneFields(internacional: string | null, nacional: string | null) {
  const parsed = parsePhone([internacional, nacional])
  return {
    whatsapp: parsed?.display ?? nacional ?? internacional,
    phoneE164: parsed?.e164 ?? null,
    phoneCountry: parsed?.country ?? null,
    phoneMobile: parsed ? parsed.isMobile : null,
  }
}

// Campos que vêm do Google e podem ser atualizados num lead existente. Telefone, endereço,
// nota e nº de avaliações só entram se o Google devolveu valor (não apaga o que já temos).
export function googleFieldsUpdate(p: PlaceResult) {
  const hasPhone = !!(p.telefoneInternacional || p.telefone)
  return {
    // Google omite websiteUri quando o negócio não tem site: só vale como "site removido" se o campo foi pedido.
    ...(FIELD_MASK.includes('places.websiteUri') ? { website: p.website ?? null } : {}),
    ...(hasPhone ? phoneFields(p.telefoneInternacional, p.telefone) : {}),
    ...(p.addressComponents ? { addressComponents: p.addressComponents as object } : {}),
    ...(p.endereco ? { address: p.endereco } : {}),
    ...(p.avaliacao != null ? { avaliacao: p.avaliacao } : {}),
    ...(p.numAvaliacoes != null ? { numAvaliacoes: p.numAvaliacoes } : {}),
  }
}

function httpError(statusCode: number, message: string) {
  return Object.assign(new Error(message), { statusCode })
}

const MAX_CIDADES = 10
const COTA_MENSAL = 5000
const DIAS_BUSCA_REPETIDA = 7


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
  statusSite?: string[]
  status?: string
  cidade?: string
  estado?: string // UF (ex.: 'SC')
  responsavel?: string // 'Max' | 'Jean' | 'nenhum' (sem responsável)
  avaliacaoMin?: number
  numAvaliacoesMin?: number
  numAvaliacoesMax?: number
  somenteCelular?: boolean
  somenteSemSiteNenhum?: boolean
}

// Cidades distintas que têm lead (de um nicho ou de todos) — alimenta os filtros por cidade.
export async function listCidades(nichoId?: string, estado?: string) {
  const rows = await prisma.prospect.findMany({
    where: { city: { not: null }, ...(nichoId ? { nichoId } : {}), ...(estado ? { state: estado } : {}) },
    select: { city: true },
    distinct: ['city'],
    orderBy: { city: 'asc' },
  })
  return rows.map((r) => r.city as string)
}

// Estados (UF) distintos que têm lead (de um nicho ou de todos) — alimenta os filtros por estado.
export async function listEstados(nichoId?: string) {
  const rows = await prisma.prospect.findMany({
    where: { state: { not: null }, ...(nichoId ? { nichoId } : {}) },
    select: { state: true },
    distinct: ['state'],
    orderBy: { state: 'asc' },
  })
  return rows.map((r) => r.state as string)
}

// Ordem padrão da tabela de Prospecção e da Campanha: maior leadScore primeiro.
export function compareLeads(
  a: { leadScore: number; avaliacao: number | null; numAvaliacoes: number | null },
  b: { leadScore: number; avaliacao: number | null; numAvaliacoes: number | null },
): number {
  return b.leadScore - a.leadScore || (b.avaliacao ?? 0) - (a.avaliacao ?? 0) || (b.numAvaliacoes ?? 0) - (a.numAvaliacoes ?? 0)
}

export async function listLeads(filters: LeadFilters) {
  const leads = await prisma.prospect.findMany({
    where: {
      nichoId: filters.nichoId,
      ...(filters.statusSite ? { statusSite: { in: filters.statusSite } } : {}),
      status: filters.status,
      city: filters.cidade,
      state: filters.estado,
      ...(filters.somenteCelular ? { phoneMobile: true } : {}),
      // Exclui quem já tem site próprio achado e confirmado (site existe, só não tá no Google).
      ...(filters.somenteSemSiteNenhum ? { NOT: { foundWebsite: { not: null }, foundWebsiteVerificar: false, foundSiteStatus: 'ok' } } : {}),
      ...(filters.responsavel ? { responsavel: filters.responsavel === 'nenhum' ? null : filters.responsavel } : {}),
      ...(filters.avaliacaoMin != null ? { avaliacao: { gte: filters.avaliacaoMin } } : {}),
      ...(filters.numAvaliacoesMin != null || filters.numAvaliacoesMax != null
        ? { numAvaliacoes: { gte: filters.numAvaliacoesMin, lte: filters.numAvaliacoesMax } }
        : {}),
    },
  })
  return withOwnerGroups(leads.sort(compareLeads))
}

// Exclui leads em lote. Destinatários de campanhas já criadas não são afetados
// (CampaignRecipient guarda nome/telefone próprios; o vínculo só vira null).
export async function deleteLeads(ids: string[]) {
  const { count } = await prisma.prospect.deleteMany({ where: { id: { in: ids } } })
  return { deleted: count }
}

export async function updateLead(id: string, data: { status?: string; notes?: string | null; responsavel?: string | null; foundWebsite?: string | null; instagramHandle?: string | null }) {
  const lead = await prisma.prospect.findUnique({ where: { id } })
  if (!lead) throw httpError(404, 'Lead não encontrado')
  const { foundWebsite, instagramHandle, ...rest } = data
  const notes = rest.notes === undefined ? undefined : rest.notes?.trim() || null
  const manual: Record<string, unknown> = {}

  // Site/@ à mão: marca como manual (buscas futuras não sobrescrevem) e reclassifica.
  if (foundWebsite !== undefined) {
    const url = foundWebsite?.trim() ? parseSiteUrl(foundWebsite) : null
    if (foundWebsite?.trim() && !url) throw httpError(400, 'Site inválido')
    const health = url ? await checkSiteHealth(url.origin) : null
    Object.assign(manual, {
      foundWebsite: url ? url.origin : null,
      foundWebsiteVerificar: false,
      foundWebsiteSource: url ? 'manual' : null,
      foundSiteStatus: health?.status ?? null,
      foundSiteCheckReason: health?.reason ?? null,
      siteManual: !!url,
    })
  }
  if (instagramHandle !== undefined) {
    const raw = instagramHandle?.trim().replace(/^@/, '').toLowerCase() ?? ''
    const handle = !raw ? null : /^[\w.]{1,30}$/.test(raw) ? raw : extractInstagramHandle(raw)
    if (raw && !handle) throw httpError(400, '@ do Instagram inválido')
    Object.assign(manual, { instagramHandle: handle, instagramVerificar: false, instagramManual: !!handle })
  }

  const updated = await prisma.prospect.update({ where: { id }, data: { ...rest, notes, ...manual } })
  if (Object.keys(manual).length === 0) return updated
  return prisma.prospect.update({ where: { id }, data: { leadScore: computeLeadScore({ ...updated, ownerGroupSize: await ownerGroupSize(updated) }) } })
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

const SITE_LABEL: Record<string, string> = {
  sem_site: 'Sem site no Google',
  so_instagram: 'Só Instagram',
  so_facebook: 'Só Facebook',
  link_bio: 'Só link na bio',
  so_ota: 'Só Booking/Airbnb',
  site_proprio: 'Site próprio',
  fora_do_ar: 'Site fora do ar',
  sem_https: 'Sem HTTPS',
  certificado_invalido: 'Problema no certificado',
  verificar: 'Verificar',
}
const CONTATO_LABEL: Record<string, string> = {
  nao_contatado: 'Não contatado', contato_1: 'Contato 1', contato_2: 'Contato 2', contato_3: 'Contato 3', sem_retorno: 'Sem retorno',
  negociando: 'Negociando', fechado: 'Fechado', recusado: 'Recusado',
}

const EXPORT_HEADERS = [
  'Nome', 'Cidade', 'Estado', 'Endereço', 'WhatsApp', 'Instagram', 'Site', 'Situação do site',
  'Avaliação', 'Nº de avaliações', 'Google Maps', 'Status de contato', 'Responsável', 'Notas',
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
    safeCell(l.instagramHandle ? `@${l.instagramHandle}` : l.instagram ?? ''),
    safeCell(l.siteUrl ?? l.website ?? l.foundWebsite ?? ''),
    // "sem_site" com site próprio já achado e confirmado na busca: não é o mesmo lead frio de "sem site nenhum".
    l.statusSite === 'sem_site' && l.foundWebsite && !l.foundWebsiteVerificar && l.foundSiteStatus === 'ok'
      ? 'Sem site no Google (site próprio achado)'
      : SITE_LABEL[l.statusSite] ?? l.statusSite,
    l.avaliacao ?? '',
    l.numAvaliacoes ?? '',
    l.googleMapsUrl ?? '',
    CONTATO_LABEL[l.status] ?? l.status,
    l.responsavel ?? '',
    safeCell(l.notes ?? ''),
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
    select: { id: true, placeId: true, website: true },
  })
  const existingIds = new Set(existing.map((e) => e.placeId))

  // placeId que já existe: atualiza só o que vem do Google (telefone, endereço, site, nota).
  // Status, responsável, notas e vínculos com campanhas não são tocados.
  let atualizados = 0
  const reclassificar: string[] = []
  for (const row of existing) {
    const p = found.get(row.placeId as string)
    if (!p) continue
    const data = googleFieldsUpdate(p)
    const siteMudou = 'website' in data && (data.website ?? null) !== (row.website ?? null)
    await prisma.prospect.update({
      where: { id: row.id },
      data: { ...data, ...(siteMudou ? { verificadoEm: null } : {}) }, // site novo: reclassifica
    })
    if (siteMudou) reclassificar.push(row.id)
    atualizados += 1
  }
  for (const id of reclassificar) enqueueSiteClassify(id, true)
  // Mesmo telefone com placeIds diferentes NÃO é descartado: os leads entram e são agrupados (ownerGroupId).
  const fresh = [...found.values()].filter((p) => !existingIds.has(p.placeId))

  const created = await prisma.prospect.createMany({
    skipDuplicates: true,
    data: fresh.map((p) => ({
      placeId: p.placeId,
      nichoId,
      arenaName: p.nome,
      address: p.endereco,
      addressComponents: (p.addressComponents ?? undefined) as object | undefined,
      ...phoneFields(p.telefoneInternacional, p.telefone),
      website: p.website,
      avaliacao: p.avaliacao,
      numAvaliacoes: p.numAvaliacoes,
      city: p.city,
      state: p.state,
    })),
  })

  // Classificação de presença digital roda em background (fila com
  // concorrência limitada) — não trava a resposta da busca.
  const novosLeads = await prisma.prospect.findMany({
    where: { placeId: { in: fresh.map((p) => p.placeId) } },
    select: { id: true },
  })
  enqueueManySiteClassify(novosLeads.map((l) => l.id))
  // Agrupa por telefone (novos e atualizados) e recalcula o score dos grupos afetados.
  const phones = fresh.map((p) => phoneFields(p.telefoneInternacional, p.telefone).phoneE164)
  for (const row of existing) { const p = found.get(row.placeId as string); if (p) phones.push(phoneFields(p.telefoneInternacional, p.telefone).phoneE164) }
  await syncOwnerGroups(phones)

  return { cidades, encontrados: found.size, novos: created.count, duplicados: found.size - created.count, atualizados }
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

  if (toCreate.length > 0) {
    await prisma.prospect.createMany({
      data: toCreate.map((row) => ({ ...row, ...phoneFields(null, row.whatsapp), whatsapp: row.whatsapp, nichoId: input.nichoId })),
    })
    // Classificação de presença digital roda em background.
    const criados = await prisma.prospect.findMany({
      where: { nichoId: input.nichoId, whatsapp: { in: toCreate.map((r) => r.whatsapp) } },
      select: { id: true },
    })
    enqueueManySiteClassify(criados.map((l) => l.id))
  }
  return { created: toCreate.length, skipped }
}

// Força reclassificação de um lead (botão "reverificar" da UI), ignorando o
// cache de 30 dias.
export async function reverificarLead(id: string) {
  const lead = await prisma.prospect.findUnique({ where: { id }, select: { id: true } })
  if (!lead) throw httpError(404, 'Lead não encontrado')
  enqueueSiteClassify(id, true)
}

// Botão "Enriquecer" da aba: enfileira os leads do nicho (busca web + score).
// Respeita o cache de 30 dias — só enriquece quem ainda não foi enriquecido.
export async function enriquecerNicho(nichoId: string) {
  const nicho = await prisma.nicho.findUnique({ where: { id: nichoId }, select: { id: true } })
  if (!nicho) throw httpError(404, 'Aba não encontrada')
  const leads = await prisma.prospect.findMany({ where: { nichoId }, select: { id: true } })
  enqueueManySiteClassify(leads.map((l) => l.id))
  return { enfileirados: leads.length, buscaConfigurada: isSearchConfigured() }
}

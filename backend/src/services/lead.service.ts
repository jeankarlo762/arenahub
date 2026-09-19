import { prisma } from '../config/database'
import { parseCidades, searchPlaces, PlaceResult } from './places.service'
import { classifySite } from './site-classifier.service'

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

export async function listLeads(filters: { nichoId: string; statusSite?: string; status?: string }) {
  const leads = await prisma.prospect.findMany({
    where: { nichoId: filters.nichoId, statusSite: filters.statusSite, status: filters.status },
  })
  return leads.sort(
    (a, b) =>
      (SITE_RANK[a.statusSite] ?? 9) - (SITE_RANK[b.statusSite] ?? 9) ||
      (b.avaliacao ?? 0) - (a.avaliacao ?? 0) ||
      (b.numAvaliacoes ?? 0) - (a.numAvaliacoes ?? 0),
  )
}

export async function updateLeadStatus(id: string, status: string) {
  const lead = await prisma.prospect.findUnique({ where: { id }, select: { id: true } })
  if (!lead) throw httpError(404, 'Lead não encontrado')
  return prisma.prospect.update({ where: { id }, data: { status } })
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

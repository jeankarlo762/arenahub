import { prisma } from '../config/database'
import { CreateProspectInput, UpdateProspectInput, ImportProspectsInput } from '../schemas/prospect.schema'

// Só dígitos, pra comparar números digitados de formas diferentes (com/sem
// +55, espaços, traço, DDI) — mesmo padrão usado em outros pontos do sistema
// que casam telefone (ex.: client.service.ts normalizePhone).
function normalizePhone(v: string): string {
  return v.replace(/\D/g, '')
}

function notFound(message: string) {
  return Object.assign(new Error(message), { statusCode: 404 })
}

export async function listProspects(filters: { status?: string; state?: string; search?: string }) {
  const where: Record<string, unknown> = {}
  if (filters.status) where.status = filters.status
  if (filters.state) where.state = filters.state
  if (filters.search) {
    where.OR = [
      { arenaName: { contains: filters.search, mode: 'insensitive' } },
      { city: { contains: filters.search, mode: 'insensitive' } },
      { whatsapp: { contains: filters.search } },
    ]
  }
  return prisma.prospect.findMany({ where, orderBy: [{ state: 'asc' }, { arenaName: 'asc' }] })
}

export async function getProspect(id: string) {
  const prospect = await prisma.prospect.findUnique({ where: { id } })
  if (!prospect) throw notFound('Prospect não encontrado')
  return prospect
}

export async function createProspect(input: CreateProspectInput) {
  return prisma.prospect.create({ data: input })
}

export async function updateProspect(id: string, input: UpdateProspectInput) {
  await getProspect(id)
  return prisma.prospect.update({ where: { id }, data: input })
}

export async function updateProspectStatus(id: string, status: string) {
  await getProspect(id)
  return prisma.prospect.update({ where: { id }, data: { status } })
}

export async function deleteProspect(id: string) {
  await getProspect(id)
  await prisma.prospect.delete({ where: { id } })
}

// Cria em lote a partir da prévia de importação (planilha) — pula linhas cujo
// WhatsApp (normalizado) já existe na base, tanto contra prospects já
// cadastrados quanto entre linhas duplicadas dentro da própria planilha.
export async function importProspects(input: ImportProspectsInput) {
  const existing = await prisma.prospect.findMany({ select: { whatsapp: true } })
  const seen = new Set(existing.map((p) => normalizePhone(p.whatsapp)))

  const toCreate: CreateProspectInput[] = []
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
    await prisma.prospect.createMany({ data: toCreate })
  }
  return { created: toCreate.length, skipped }
}

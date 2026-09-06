import { prisma } from '../config/database'
import { CreateProspectInput, UpdateProspectInput } from '../schemas/prospect.schema'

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

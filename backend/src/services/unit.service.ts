import { prisma } from '../shared/config/database'
import { CreateUnitInput, UpdateUnitInput } from '../schemas/unit.schema'

export async function listUnits() {
  return prisma.unit.findMany({ orderBy: { createdAt: 'asc' } })
}

export async function createUnit(input: CreateUnitInput) {
  return prisma.unit.create({
    data: {
      name: input.name,
      address: input.address ?? null,
    },
  })
}

export async function updateUnit(id: string, input: UpdateUnitInput) {
  return prisma.unit.update({
    where: { id },
    data: {
      name: input.name,
      address: input.address === undefined ? undefined : (input.address ?? null),
      active: input.active,
    },
  })
}

export async function deleteUnit(id: string) {
  return prisma.unit.delete({ where: { id } })
}

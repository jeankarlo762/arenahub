import { prisma } from '../shared/config/database'
import { hashPassword } from '../shared/security/password'

/** Cria uma arena com um administrador e uma quadra aberta todos os dias das 06:00 às 23:00. */
export async function createArena(label: string) {
  const tenant = await prisma.tenant.create({
    data: { name: `Arena ${label}`, email: `arena-${label}@teste.com`, bookingSlug: `arena-${label}` },
  })
  const password = 'senha-forte-123'
  const user = await prisma.user.create({
    data: { name: `Admin ${label}`, email: `admin-${label}@teste.com`, passwordHash: await hashPassword(password), role: 'ADMIN', tenantId: tenant.id },
  })
  const court = await prisma.court.create({
    data: {
      tenantId: tenant.id,
      name: `Quadra ${label}`,
      type: 'Beach Tennis',
      pricePerSlot: 100,
      schedules: { create: Array.from({ length: 7 }, (_, dayOfWeek) => ({ tenantId: tenant.id, dayOfWeek, openTime: '06:00', closeTime: '23:00' })) },
    },
  })
  return { tenant, user, court, password }
}

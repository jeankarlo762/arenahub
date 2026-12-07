import { prisma } from '../shared/config/database'
import { timeToMinutes, closingTimeToMinutes } from '../shared/lib/date'
import type { EstablishmentInput } from '../schemas/establishment.schema'

// Configurações → Estabelecimento: cores do painel, horário em que a arena abre e fecha e a duração
// única de cada agendamento. Tenant não passa pelo isolamento automático do Prisma: o tenantId é
// sempre explícito, vindo do usuário autenticado.

export interface EstablishmentView {
  brandPrimary: string | null
  brandSecondary: string | null
  brandTertiary: string | null
  openTime: string | null
  closeTime: string | null
  bookingDuration: number | null
}

const SELECT = {
  brandPrimary: true,
  brandSecondary: true,
  brandTertiary: true,
  openTime: true,
  closeTime: true,
  bookingDuration: true,
} as const

const EMPTY: EstablishmentView = {
  brandPrimary: null, brandSecondary: null, brandTertiary: null, openTime: null, closeTime: null, bookingDuration: null,
}

export async function getEstablishment(tenantId: string): Promise<EstablishmentView> {
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: SELECT })
  return tenant ?? EMPTY
}

/**
 * Salva o Estabelecimento. A duração única é gravada na hora em todas as quadras da arena (é ela que a
 * agenda, o preço e o link público usam); quadra nova nasce com ela (ver applyEstablishmentDuration).
 */
export async function saveEstablishment(tenantId: string, input: EstablishmentInput): Promise<EstablishmentView> {
  return prisma.$transaction(async (tx) => {
    const saved = await tx.tenant.update({ where: { id: tenantId }, data: input, select: SELECT })
    if (input.bookingDuration !== null) {
      await tx.court.updateMany({ where: { tenantId }, data: { slotMinutes: input.bookingDuration } })
    }
    return saved
  })
}

/** Duração única da arena, ou null se cada quadra ainda tem a sua. */
export async function getBookingDuration(tenantId: string | null | undefined): Promise<number | null> {
  if (!tenantId) return null
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { bookingDuration: true } })
  return tenant?.bookingDuration ?? null
}

/**
 * Janela em que a arena funciona, em minutos do dia ([abre, fecha), fecha = 1440 para meia-noite), ou null
 * se não foi definida. É um LIMITE: a agenda de cada quadra é a interseção dela com as faixas/turnos.
 */
export async function getOpeningWindow(tenantId: string): Promise<{ open: number; close: number } | null> {
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { openTime: true, closeTime: true } })
  if (!tenant?.openTime || !tenant.closeTime) return null
  return { open: timeToMinutes(tenant.openTime), close: closingTimeToMinutes(tenant.closeTime) }
}

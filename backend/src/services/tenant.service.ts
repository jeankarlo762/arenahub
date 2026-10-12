import { prisma, Db } from '../config/database'
import { hashPassword } from '../utils/password'
import { tenantStore, getUser } from '../config/tenant-context'

export interface CreateOrReactivateTenantInput {
  name: string
  email: string
  phone?: string
  mrrValue: number
  setupFee: number
  modulesConfig?: string | null
  /** Opcional — quando omitido, só o usuário de suporte padrão é criado. */
  adminName?: string
  adminEmail?: string
  adminPassword?: string
  /** Login temporário: se definido, a arena é excluída automaticamente após esta data. */
  expiresAt?: Date | null
  /** Dados cadastrais vindos do briefing de Cadastro (todos opcionais). */
  document?: string | null
  legalName?: string | null
  ownerName?: string | null
  phone2?: string | null
}

// "Arena Tribo" -> "arenatribo" — sem acento, sem espaço, só a-z0-9. Filtra
// caractere a caractere (em vez de uma classe de regex com marcas de acento
// literais) pra não depender de colar unicode combinante no código-fonte.
function slugifyArenaName(name: string): string {
  let out = ''
  for (const ch of name.normalize('NFD')) {
    const code = ch.codePointAt(0) ?? 0
    if (code >= 0x0300 && code <= 0x036f) continue // marca de acento combinante
    if (/[a-zA-Z0-9]/.test(ch)) out += ch.toLowerCase()
  }
  return out
}

const SUPPORT_PASSWORD = '@Grupomk#!'

// Toda arena ganha um login de suporte da MK automaticamente — garante acesso
// mesmo quando nenhum admin é informado na criação (fluxo automático a partir
// do briefing de cadastro). Em colisão de e-mail (duas arenas com nome muito
// parecido), tenta sufixos numéricos antes de desistir.
async function createSupportUser(tx: Db, tenantId: string, arenaName: string): Promise<void> {
  const passwordHash = await hashPassword(SUPPORT_PASSWORD)
  const baseSlug = slugifyArenaName(arenaName) || 'arena'
  const name = `Suporte MK - ${arenaName}`

  for (let attempt = 0; attempt < 5; attempt++) {
    const slug = attempt === 0 ? baseSlug : `${baseSlug}${attempt + 1}`
    const email = `suportemk-${slug}@gmail.com`
    try {
      await tx.user.create({ data: { name, email, passwordHash, role: 'ADMIN', tenantId, active: true } })
      return
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002' && attempt < 4) continue
      throw err
    }
  }
}

/**
 * Creates a new tenant + usuário de suporte padrão (sempre) + admin informado
 * (quando fornecido), ou — se um tenant inativo (soft-deleted) já ocupa esse
 * email — reativa com os dados recém-enviados. Compartilhada pelo fluxo
 * direto "novo tenant" do SuperAdmin, pela automação do briefing de cadastro
 * e pelo provisionamento do Pipeline, então todos ficam com as mesmas regras.
 */
export async function createOrReactivateTenant(input: CreateOrReactivateTenantInput) {
  const hasAdmin = !!(input.adminName && input.adminEmail && input.adminPassword)
  const adminPasswordHash = hasAdmin ? await hashPassword(input.adminPassword as string) : null
  const existingTenant = await prisma.tenant.findUnique({ where: { email: input.email } })

  if (existingTenant) {
    if (existingTenant.active) {
      throw Object.assign(new Error('Email da arena já cadastrado'), { statusCode: 409, code: 'CONFLICT' })
    }

    const existingUser = hasAdmin
      ? await prisma.user.findUnique({ where: { email: input.adminEmail } })
      : null
    if (existingUser && existingUser.tenantId !== existingTenant.id) {
      throw Object.assign(new Error('Email do admin já está em uso'), { statusCode: 409, code: 'CONFLICT' })
    }

    const tenant = await prisma.$transaction(async (tx) => {
      const updated = await tx.tenant.update({
        where: { id: existingTenant.id },
        data: {
          name: input.name,
          phone: input.phone,
          mrrValue: input.mrrValue,
          setupFee: input.setupFee,
          modulesConfig: input.modulesConfig ?? null,
          active: true,
          trialExpiresAt: input.expiresAt ?? null,
          ...(input.document !== undefined && { document: input.document }),
          ...(input.legalName !== undefined && { legalName: input.legalName }),
          ...(input.ownerName !== undefined && { ownerName: input.ownerName }),
          ...(input.phone2 !== undefined && { phone2: input.phone2 }),
        },
      })

      if (hasAdmin) {
        if (existingUser) {
          await tx.user.update({
            where: { id: existingUser.id },
            data: { name: input.adminName, passwordHash: adminPasswordHash as string, role: 'ADMIN', active: true },
          })
        } else {
          await tx.user.create({
            data: { name: input.adminName as string, email: input.adminEmail as string, passwordHash: adminPasswordHash as string, role: 'ADMIN', tenantId: updated.id },
          })
        }
      }

      // Reativação: só cria o suporte se ainda não existir um pra essa arena
      // (evita duplicar em reativações repetidas).
      const hasSupport = await tx.user.findFirst({ where: { tenantId: updated.id, email: { startsWith: 'suportemk-' } } })
      if (!hasSupport) await createSupportUser(tx, updated.id, input.name)

      return updated
    })

    return { tenant, reactivated: true }
  }

  const existingUser = hasAdmin
    ? await prisma.user.findUnique({ where: { email: input.adminEmail } })
    : null
  if (existingUser) {
    throw Object.assign(new Error('Email do admin já está em uso'), { statusCode: 409, code: 'CONFLICT' })
  }

  const tenant = await prisma.$transaction(async (tx) => {
    const created = await tx.tenant.create({
      data: {
        name: input.name,
        email: input.email,
        phone: input.phone,
        mrrValue: input.mrrValue,
        setupFee: input.setupFee,
        modulesConfig: input.modulesConfig ?? null,
        trialExpiresAt: input.expiresAt ?? null,
        document: input.document ?? null,
        legalName: input.legalName ?? null,
        ownerName: input.ownerName ?? null,
        phone2: input.phone2 ?? null,
      },
    })

    if (hasAdmin) {
      await tx.user.create({
        data: {
          name: input.adminName as string,
          email: input.adminEmail as string,
          passwordHash: adminPasswordHash as string,
          role: 'ADMIN',
          tenantId: created.id,
        },
      })
    }

    await createSupportUser(tx, created.id, input.name)

    return created
  })

  return { tenant, reactivated: false }
}

/**
 * Toda arena precisa ter um Cliente (PipelineLead) associado — normalmente já
 * existe, porque a arena nasce a partir de um lead que percorreu o funil.
 * O único caminho que cria uma arena sem lead é a criação direta pelo super
 * admin (`POST /superadmin/tenants`, fora do Pipe) — chamada só ali, logo
 * após criar o tenant, pra fechar essa exceção sem duplicar lead nos outros
 * dois fluxos (briefing de cadastro e provisionamento do Pipeline), que já
 * chegam aqui a partir de um lead existente.
 */
export async function ensureLeadForTenant(
  tenant: { id: string; name: string; email: string; phone: string | null },
): Promise<void> {
  const existing = await prisma.pipelineLead.findUnique({ where: { tenantId: tenant.id } })
  if (existing) return
  await prisma.pipelineLead.create({
    data: {
      arenaName: tenant.name,
      contactName: tenant.name,
      email: tenant.email,
      phone: tenant.phone ?? '',
      tenantId: tenant.id,
      stage: 'ENTREGA_RECENTE',
      stageChangedAt: new Date(),
      validatedAt: new Date(),
    },
  })
}

/**
 * Removes a tenant and every record that belongs to it. Used only by the
 * SuperAdmin "excluir arena" action (deliberate, manual) — the temporary-
 * login expiry scheduler deactivates instead of deleting, see
 * `deactivateExpiredTenants`.
 */
export async function deleteTenantCompletely(tenantId: string): Promise<void> {
  await prisma.$transaction([
    prisma.barOrderItem.deleteMany({ where: { tenantId } }),
    prisma.barTransaction.deleteMany({ where: { tenantId } }),
    prisma.barOrder.deleteMany({ where: { tenantId } }),
    prisma.barProduct.deleteMany({ where: { tenantId } }),
    prisma.barCategory.deleteMany({ where: { tenantId } }),
    prisma.payment.deleteMany({ where: { tenantId } }),
    prisma.booking.deleteMany({ where: { tenantId } }),
    prisma.tournamentTeam.deleteMany({ where: { tenantId } }),
    prisma.tournament.deleteMany({ where: { tenantId } }),
    prisma.rentalPayment.deleteMany({ where: { tenantId } }),
    prisma.rental.deleteMany({ where: { tenantId } }),
    prisma.schedule.deleteMany({ where: { tenantId } }),
    prisma.court.deleteMany({ where: { tenantId } }),
    prisma.paymentFee.deleteMany({ where: { tenantId } }),
    prisma.client.deleteMany({ where: { tenantId } }),
    prisma.player.deleteMany({ where: { tenantId } }),
    prisma.auditLog.deleteMany({ where: { tenantId } }),
    prisma.supportTicketMessage.deleteMany({ where: { ticket: { tenantId } } }),
    prisma.supportTicket.deleteMany({ where: { tenantId } }),
    prisma.businessHours.deleteMany({ where: { tenantId } }),
    prisma.tenantPaymentAccount.deleteMany({ where: { tenantId } }),
    // Landing page: o site importado guarda até ~25 MB de bytea por arena, não pode ficar órfão.
    prisma.landingSiteFile.deleteMany({ where: { tenantId } }),
    prisma.landingPageAsset.deleteMany({ where: { tenantId } }),
    prisma.landingPage.deleteMany({ where: { tenantId } }),
    prisma.fixedExpense.deleteMany({ where: { tenantId } }),
    prisma.pipelineLead.deleteMany({ where: { tenantId } }),
    prisma.user.deleteMany({ where: { tenantId } }),
    prisma.tenantBranding.deleteMany({ where: { tenantId } }),
    prisma.tenant.delete({ where: { id: tenantId } }),
  ])
}

/**
 * RESET SYSTEM: apaga TODAS as informações da arena (agendamentos, pagamentos,
 * mensalistas, clientes, bar/comandas, torneios, cupons/promoções, quadras,
 * horários e demais configurações, landing page). Mantém a conta: a arena em
 * si, os usuários (logins), módulos/funções contratados, as conexões
 * (WhatsApp, cobrança) e a trilha de auditoria. Roda sem filtro de unidade
 * (arena inteira) e mantém o usuário no contexto para a auditoria.
 */
export async function resetTenantData(tenantId: string): Promise<void> {
  // Trava de segurança: sem um tenantId válido o filtro do Prisma ficaria vazio e apagaria dados de todas as arenas.
  if (typeof tenantId !== 'string' || tenantId.trim() === '') {
    throw Object.assign(new Error('Arena não identificada'), { statusCode: 400 })
  }
  const acting = getUser() ?? null
  await tenantStore.run({ tenantId, unitId: null, user: acting }, async () => {
    await prisma.$transaction([
      prisma.couponRedemption.deleteMany({ where: { tenantId } }),
      prisma.promotionItem.deleteMany({ where: { tenantId } }),
      prisma.payment.deleteMany({ where: { tenantId } }),
      prisma.booking.deleteMany({ where: { tenantId } }),
      prisma.rentalPayment.deleteMany({ where: { tenantId } }),
      prisma.rental.deleteMany({ where: { tenantId } }),
      prisma.barTransaction.deleteMany({ where: { tenantId } }),
      prisma.barOrderItem.deleteMany({ where: { tenantId } }),
      prisma.barOrder.deleteMany({ where: { tenantId } }),
      prisma.barProductPhoto.deleteMany({ where: { tenantId } }),
      prisma.barProduct.deleteMany({ where: { tenantId } }),
      prisma.barCategory.deleteMany({ where: { tenantId } }),
      prisma.tournamentTeam.deleteMany({ where: { tenantId } }),
      prisma.tournament.deleteMany({ where: { tenantId } }),
      prisma.player.deleteMany({ where: { tenantId } }),
      prisma.promotion.deleteMany({ where: { tenantId } }),
      prisma.coupon.deleteMany({ where: { tenantId } }),
      prisma.courtSlotPrice.deleteMany({ where: { tenantId } }),
      prisma.courtPhoto.deleteMany({ where: { tenantId } }),
      prisma.timePeriod.deleteMany({ where: { tenantId } }),
      prisma.schedule.deleteMany({ where: { tenantId } }),
      prisma.court.deleteMany({ where: { tenantId } }),
      prisma.client.deleteMany({ where: { tenantId } }),
      prisma.shift.deleteMany({ where: { tenantId } }),
      prisma.businessHours.deleteMany({ where: { tenantId } }),
      prisma.paymentFee.deleteMany({ where: { tenantId } }),
      prisma.fixedExpense.deleteMany({ where: { tenantId } }),
      prisma.landingPageEvent.deleteMany({ where: { tenantId } }),
      prisma.landingPageAsset.deleteMany({ where: { tenantId } }),
      prisma.landingPage.deleteMany({ where: { tenantId } }),
      prisma.systemAlert.deleteMany({ where: { tenantId } }),
      prisma.unit.deleteMany({ where: { tenantId } }),
    ])

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: acting?.id ?? null,
        userName: acting?.name ?? null,
        userEmail: acting?.email ?? null,
        userRole: acting?.role ?? null,
        action: 'RESET_SYSTEM',
        entity: 'Tenant',
        entityId: tenantId,
        summary: `${acting?.name ?? 'Usuário'} resetou o sistema (todas as informações da arena foram apagadas)`,
      },
    })
  })
}

/**
 * Finds every tenant whose temporary-login access has just expired and
 * DEACTIVATES it (active=false) — does not delete anything. `active: true`
 * in the filter keeps this idempotent: a tenant already deactivated by a
 * previous run (or manually) isn't touched/logged again on the next tick.
 * Called by the expiry scheduler on a fixed interval — never throws, so one
 * failing tenant doesn't block the rest.
 */
export async function deactivateExpiredTenants(): Promise<number> {
  const expired = await prisma.tenant.findMany({
    where: { trialExpiresAt: { lte: new Date() }, active: true },
    select: { id: true, name: true },
  })

  let deactivated = 0
  for (const tenant of expired) {
    try {
      await prisma.tenant.update({ where: { id: tenant.id }, data: { active: false } })
      deactivated++
      console.log(`[Login temporário] Arena "${tenant.name}" desativada automaticamente (acesso expirado)`)
    } catch (err) {
      console.error(`[Login temporário] Erro ao desativar arena expirada "${tenant.name}" (${tenant.id}):`, err)
    }
  }
  return deactivated
}

/**
 * Cards informativos do drawer de Cliente no superadmin (quadras, agendamentos,
 * bar) — roda fora do contexto normal de tenant (superadmin não "está logado
 * como" a arena), por isso usa `tenantStore.run` pra popular o tenantId só
 * durante essas consultas, mesmo padrão já usado no provisionamento do Pipeline.
 */
export async function getTenantDashboardSummary(tenantId: string) {
  return tenantStore.run({ tenantId, unitId: null, user: null }, async () => {
    const startOfMonth = new Date()
    startOfMonth.setDate(1)
    startOfMonth.setHours(0, 0, 0, 0)

    const [courtsActive, courtsTotal, bookingsTotal, bookingsThisMonth, barOrdersTotal, barRevenue] = await Promise.all([
      prisma.court.count({ where: { tenantId, active: true } }),
      prisma.court.count({ where: { tenantId } }),
      prisma.booking.count({ where: { tenantId } }),
      prisma.booking.count({ where: { tenantId, createdAt: { gte: startOfMonth } } }),
      prisma.barOrder.count({ where: { tenantId } }),
      prisma.barTransaction.aggregate({ where: { tenantId }, _sum: { amount: true } }),
    ])

    return {
      courts: { active: courtsActive, total: courtsTotal },
      bookings: { total: bookingsTotal, thisMonth: bookingsThisMonth },
      bar: { ordersTotal: barOrdersTotal, revenueTotal: Number(barRevenue._sum.amount ?? 0) },
    }
  })
}

// Quadras do tenant, pro drawer de Cliente do super admin — permite excluir
// (soft delete, mesma regra do painel do tenant) quadras inativas direto
// dali, inclusive até não sobrar nenhuma quadra cadastrada.
export async function listTenantCourts(tenantId: string) {
  return tenantStore.run({ tenantId, unitId: null, user: null }, async () => {
    return prisma.court.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true, type: true, active: true, _count: { select: { bookings: true } } },
      orderBy: { name: 'asc' },
    })
  })
}

export async function deleteTenantCourt(tenantId: string, courtId: string) {
  return tenantStore.run({ tenantId, unitId: null, user: null }, async () => {
    const court = await prisma.court.findFirst({ where: { id: courtId, deletedAt: null } })
    if (!court) {
      throw Object.assign(new Error('Quadra não encontrada'), { statusCode: 404 })
    }
    return prisma.court.update({ where: { id: courtId }, data: { active: false, deletedAt: new Date() } })
  })
}

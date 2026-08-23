import { prisma } from '../config/database'
import { hashPassword } from '../utils/password'

export interface CreateOrReactivateTenantInput {
  name: string
  email: string
  phone?: string
  mrrValue: number
  setupFee: number
  modulesConfig?: string | null
  adminName: string
  adminEmail: string
  adminPassword: string
  /** Login temporário: se definido, a arena é excluída automaticamente após esta data. */
  expiresAt?: Date | null
}

/**
 * Creates a new tenant + admin user, or — if an inactive (soft-deleted) tenant
 * already holds that email — reactivates it with the freshly submitted data.
 * Shared by the direct SuperAdmin "novo tenant" flow and the Pipeline's
 * provisioning step, so both stay in sync with the same conflict rules.
 */
export async function createOrReactivateTenant(input: CreateOrReactivateTenantInput) {
  const passwordHash = await hashPassword(input.adminPassword)
  const existingTenant = await prisma.tenant.findUnique({ where: { email: input.email } })

  if (existingTenant) {
    if (existingTenant.active) {
      throw Object.assign(new Error('Email da arena já cadastrado'), { statusCode: 409, code: 'CONFLICT' })
    }

    const existingUser = await prisma.user.findUnique({ where: { email: input.adminEmail } })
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
        },
      })

      if (existingUser) {
        await tx.user.update({
          where: { id: existingUser.id },
          data: { name: input.adminName, passwordHash, role: 'ADMIN', active: true },
        })
      } else {
        await tx.user.create({
          data: { name: input.adminName, email: input.adminEmail, passwordHash, role: 'ADMIN', tenantId: updated.id },
        })
      }

      return updated
    })

    return { tenant, reactivated: true }
  }

  const existingUser = await prisma.user.findUnique({ where: { email: input.adminEmail } })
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
      },
    })

    await tx.user.create({
      data: {
        name: input.adminName,
        email: input.adminEmail,
        passwordHash,
        role: 'ADMIN',
        tenantId: created.id,
      },
    })

    return created
  })

  return { tenant, reactivated: false }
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
    prisma.pipelineLead.deleteMany({ where: { tenantId } }),
    prisma.user.deleteMany({ where: { tenantId } }),
    prisma.tenantBranding.deleteMany({ where: { tenantId } }),
    prisma.tenant.delete({ where: { id: tenantId } }),
  ])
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

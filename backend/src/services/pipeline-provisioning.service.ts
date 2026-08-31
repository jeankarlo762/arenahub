import { prisma } from '../config/database'
import { tenantStore, getUser } from '../config/tenant-context'
import * as tenantService from './tenant.service'
import * as pipelineService from './pipeline.service'
import * as courtService from './court.service'
import * as businessHoursService from './business-hours.service'
import * as settingsService from './settings.service'
import * as barService from './bar.service'
import * as timePeriodService from './time-period.service'
import * as marketingService from './marketing.service'
import { hashPassword } from '../utils/password'
import { ProvisionInput } from '../schemas/pipeline.schema'

/**
 * Cria o tenant a partir dos dados já coletados no briefing de Cadastro
 * (arenaName/email/phone/etc, já atualizados no PipelineLead quando o lead
 * respondeu o bloco de dados empresariais) — sem exigir quadras/horários
 * ainda. É o botão "Criar tenant" que a equipe MK aciona depois de revisar o
 * cadastro; a configuração técnica completa (quadras, horários, bar...) fica
 * pro passo seguinte, via `provisionTenant`, usando o tenant já criado aqui.
 */
export async function createTenantFromLead(leadId: string) {
  const lead = await pipelineService.getLead(leadId)
  if (lead.tenantId) {
    throw Object.assign(new Error('Esta arena já foi criada para este lead'), { statusCode: 409 })
  }

  const { tenant } = await tenantService.createOrReactivateTenant({
    name: lead.arenaName,
    email: lead.email,
    phone: lead.phone,
    mrrValue: Number(lead.mrrValue),
    setupFee: Number(lead.setupFee),
  })

  const updated = await prisma.pipelineLead.update({
    where: { id: leadId },
    data: { tenantId: tenant.id },
    include: { contract: { select: { id: true, status: true, signUrl: true } }, tenant: { select: { id: true, name: true, active: true } } },
  })

  // Avança pra "Configuração" só se a etapa já permitir (contrato assinado);
  // criar o tenant não deve travar por causa disso — quem cuida do gate de
  // contrato continua sendo a mudança de etapa manual, como já era.
  try {
    return await pipelineService.changeStage(leadId, 'CONFIGURACAO')
  } catch {
    return updated
  }
}

/**
 * Autoprovisiona a base completa de um cliente a partir do briefing da etapa
 * "Configuração": cria (ou reaproveita, numa reexecução após falha) o tenant +
 * usuário admin, depois cria quadras, horários, taxas, bar e importa clientes
 * dentro de UMA transação atômica — ou tudo é criado, ou nada é. Ao final,
 * avança o lead pra "Pronto".
 */
export async function provisionTenant(leadId: string, input: ProvisionInput) {
  const lead = await pipelineService.getLead(leadId)

  let tenantId = lead.tenantId
  if (!tenantId) {
    const { tenant } = await tenantService.createOrReactivateTenant({
      name: lead.arenaName,
      email: lead.email,
      phone: lead.phone,
      mrrValue: Number(lead.mrrValue),
      setupFee: Number(lead.setupFee),
      adminName: input.adminName,
      adminEmail: input.adminEmail,
      adminPassword: input.adminPassword,
    })
    tenantId = tenant.id
    // Persiste o vínculo já — se o passo seguinte falhar, uma nova tentativa
    // reaproveita esse tenant em vez de tentar criar outro com o mesmo email.
    await prisma.pipelineLead.update({ where: { id: leadId }, data: { tenantId } })
  }

  await tenantStore.run({ tenantId, unitId: null, user: getUser() ?? null }, async () => {
    // Idempotência em reexecuções: se uma tentativa anterior já commitou a
    // transação abaixo (quadras/produtos/clientes) mas falhou antes do
    // changeStage final, uma quadra já existe pro tenant — pula a recriação
    // (que não é idempotente) e só garante o avanço de etapa no final.
    const alreadyProvisioned = await prisma.court.count({ where: { tenantId } })
    if (alreadyProvisioned > 0) return

    try {
      await prisma.$transaction(async (tx) => {
        for (const court of input.courts) {
          await courtService.createCourt(court, tx)
        }
        await businessHoursService.setBusinessHours(input.businessHours, tx)
        for (const fee of input.paymentFees) {
          await settingsService.upsertPaymentFee(fee.method, fee.feePercent, tx)
        }
        for (const category of input.barCategories) {
          await barService.createCategory(category, tx)
        }
        for (const product of input.barProducts) {
          await barService.createProduct(product, tx)
        }
        if (input.clients.length) {
          await tx.client.createMany({
            data: input.clients.map((c) => ({ ...c, tenantId })),
          })
        }
        // Usuários extras (a senha é sempre definida pela equipe MK na
        // revisão do provisionamento, nunca vem do briefing público).
        for (const user of input.additionalUsers) {
          const passwordHash = await hashPassword(user.password)
          await tx.user.create({
            data: { name: user.name, email: user.email, passwordHash, role: user.role, tenantId, active: true },
          })
        }
        // Faixas de horário — courtId sempre null aqui (courts acabaram de
        // ser criadas acima, sem vínculo ainda com o que veio do briefing).
        for (const period of input.timePeriods) {
          await timePeriodService.createTimePeriod({ ...period, courtId: null }, tx)
        }
        for (const coupon of input.coupons) {
          await marketingService.createCoupon(coupon, tx)
        }
      }, { timeout: 30000 })
    } catch (err) {
      const e = err as { code?: string; meta?: { target?: string[] } }
      if (e.code === 'P2002') {
        const target = e.meta?.target?.join(',') ?? ''
        const message = target.includes('email')
          ? 'E-mail de usuário duplicado no briefing (já usado por outra conta) — corrija e reenvie'
          : target.includes('code')
            ? 'Código de cupom duplicado no briefing — corrija e reenvie'
            : 'Nome de categoria do bar duplicado no briefing — corrija e reenvie'
        throw Object.assign(new Error(message), { statusCode: 400 })
      }
      throw err
    }
  })

  return pipelineService.changeStage(leadId, 'PRONTO')
}

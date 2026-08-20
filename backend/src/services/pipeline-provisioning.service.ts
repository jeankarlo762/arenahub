import { prisma } from '../config/database'
import { tenantStore, getUser } from '../config/tenant-context'
import * as tenantService from './tenant.service'
import * as pipelineService from './pipeline.service'
import * as courtService from './court.service'
import * as businessHoursService from './business-hours.service'
import * as settingsService from './settings.service'
import * as barService from './bar.service'
import { ProvisionInput } from '../schemas/pipeline.schema'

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

  await tenantStore.run({ tenantId, user: getUser() ?? null }, async () => {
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
      }, { timeout: 30000 })
    } catch (err) {
      const e = err as { code?: string }
      if (e.code === 'P2002') {
        throw Object.assign(
          new Error('Nome de categoria do bar duplicado no briefing — corrija e reenvie'),
          { statusCode: 400 },
        )
      }
      throw err
    }
  })

  return pipelineService.changeStage(leadId, 'PRONTO')
}

import { randomBytes } from 'crypto'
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
    document: lead.document,
    legalName: lead.legalName,
    ownerName: lead.ownerName,
    phone2: lead.phone2,
  })

  const updated = await prisma.pipelineLead.update({
    where: { id: leadId },
    data: { tenantId: tenant.id },
    include: { contract: { select: { id: true, status: true, signUrl: true } }, tenant: { select: { id: true, name: true, active: true } } },
  })

  // Cadastro concluído — avança pra Contrato sozinho. Best-effort: criar o
  // tenant não deve falhar por causa de uma corrida na troca de etapa.
  try {
    return await pipelineService.changeStage(leadId, 'CONTRATO')
  } catch {
    return updated
  }
}

/**
 * Núcleo do provisionamento, independente de PipelineLead: cria quadras,
 * horários, taxas, bar, clientes, usuários extras, faixas, cupons e
 * bookingSlug numa transação atômica, dentro do contexto do tenant.
 * Idempotente: se o tenant já tem quadra, pula (reexecução após falha).
 * Usada por `provisionTenant` (pipeline) e pela integração CRM.
 */
export async function provisionTenantCore(tenantId: string, input: ProvisionInput): Promise<{ skipped: boolean }> {
  return tenantStore.run({ tenantId, unitId: null, user: getUser() ?? null }, async () => {
    // Idempotência em reexecuções: se uma tentativa anterior já commitou a
    // transação abaixo (quadras/produtos/clientes) mas falhou antes do
    // changeStage final, uma quadra já existe pro tenant — pula a recriação
    // (que não é idempotente) e só garante o avanço de etapa no final.
    const alreadyProvisioned = await prisma.court.count({ where: { tenantId } })
    // `skipped` avisa quem chamou que NADA foi criado (as senhas geradas para os usuários do briefing não foram aplicadas).
    if (alreadyProvisioned > 0) return { skipped: true }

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
        if (input.bookingSlug) {
          await tx.tenant.update({ where: { id: tenantId }, data: { bookingSlug: input.bookingSlug } })
        }
      }, { timeout: 30000 })
      return { skipped: false }
    } catch (err) {
      const e = err as { code?: string; meta?: { target?: string[] } }
      if (e.code === 'P2002') {
        const target = e.meta?.target?.join(',') ?? ''
        const message = target.includes('bookingSlug')
          ? 'Link público já está em uso por outra arena — escolha outro'
          : target.includes('email')
            ? 'E-mail de usuário duplicado no briefing (já usado por outra conta) — corrija e reenvie'
            : target.includes('code')
              ? 'Código de cupom duplicado no briefing — corrija e reenvie'
              : 'Nome de categoria do bar duplicado no briefing — corrija e reenvie'
        throw Object.assign(new Error(message), { statusCode: 400 })
      }
      throw err
    }
  })
}

/**
 * Autoprovisiona a base completa de um cliente: cria (ou reaproveita, numa
 * reexecução após falha) o tenant + usuário admin, depois cria quadras,
 * horários, taxas, bar e importa clientes dentro de UMA transação atômica —
 * ou tudo é criado, ou nada é. Ao final, avança o lead pra "Validação". Usada
 * tanto pelo botão "Auto configuração" (input vem do briefing técnico, via
 * `autoConfigure`) quanto pela tela manual `ConfiguracaoPage` (input vem do
 * formulário preenchido à mão) — mesma função, duas origens de input.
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

  // Move pra Configuração ANTES de tentar provisionar — se a transação
  // abaixo falhar, o lead fica visivelmente parado aqui (rede de segurança:
  // a tela manual de Configuração resolve dados inconsistentes do briefing).
  try {
    await pipelineService.changeStage(leadId, 'CONFIGURACAO')
  } catch (err) {
    console.error(`[Pipeline] Falha ao mover lead ${leadId} pra Configuração antes de provisionar:`, err)
  }

  await provisionTenantCore(tenantId, input)

  return pipelineService.changeStage(leadId, 'VALIDACAO')
}

// ---------- Auto configuração (a partir da ficha técnica) ----------

// Tipos brutos das respostas estruturadas do briefing — o shape já foi
// validado pelos schemas em briefing.schema.ts no momento do envio, então
// aqui só remontamos o ProvisionInput a partir do fieldType de cada campo do
// template TECNICO ativo (o id do campo — chave do JSON de respostas — não
// diz sozinho qual bloco é).
export type GeneratedUserPassword = { name: string; email: string; password: string }

/**
 * Versão pura do mapeamento: monta o ProvisionInput a partir dos campos
 * (id + fieldType) e do mapa de respostas (answers[fieldId]). Sem acesso a
 * banco. Fonte única de verdade usada pelo briefing e pela integração CRM.
 */
export function buildProvisionInput(
  fields: { id: string; fieldType: string }[],
  answers: Record<string, unknown>,
): { input: ProvisionInput; generatedPasswords: GeneratedUserPassword[] } {
  const generatedPasswords: GeneratedUserPassword[] = []

  const input: ProvisionInput = {
    courts: [],
    businessHours: [],
    paymentFees: [],
    barCategories: [],
    barProducts: [],
    clients: [],
    additionalUsers: [],
    timePeriods: [],
    coupons: [],
  }
  let bookingSlug: string | undefined

  for (const field of fields) {
    const value = answers[field.id]
    if (value === undefined) continue
    switch (field.fieldType) {
      case 'COURTS_LIST':
        input.courts = value as ProvisionInput['courts']
        break
      case 'BUSINESS_HOURS':
        input.businessHours = value as ProvisionInput['businessHours']
        break
      case 'PAYMENT_FEES':
        input.paymentFees = value as ProvisionInput['paymentFees']
        break
      case 'BAR_CATEGORIES':
        input.barCategories = value as string[]
        break
      case 'BAR_PRODUCTS':
        input.barProducts = value as ProvisionInput['barProducts']
        break
      case 'TIME_PERIODS':
        input.timePeriods = value as ProvisionInput['timePeriods']
        break
      case 'COUPONS':
        input.coupons = value as ProvisionInput['coupons']
        break
      case 'PUBLIC_SLUG':
        bookingSlug = value as string
        break
      case 'USERS': {
        const users = (Array.isArray(value) ? value : []) as { name: string; email: string; role: 'ADMIN' | 'OPERATOR' }[]
        input.additionalUsers = users.map((u) => {
          const password = randomBytes(6).toString('base64url')
          generatedPasswords.push({ name: u.name, email: u.email, password })
          return { ...u, password }
        })
        break
      }
      default:
        break
    }
  }

  if (input.courts.length === 0) {
    throw Object.assign(new Error('A ficha técnica não tem nenhuma quadra cadastrada'), { statusCode: 409 })
  }
  if (input.businessHours.length !== 7) {
    throw Object.assign(new Error('A ficha técnica não tem o horário de funcionamento completo'), { statusCode: 409 })
  }

  return { input: { ...input, bookingSlug }, generatedPasswords }
}

/**
 * Monta o ProvisionInput a partir da última resposta TECNICO do lead, pronto
 * pra alimentar `provisionTenant` sem passar pelo formulário manual. Usuários
 * extras do briefing não trazem senha (o cliente não deve digitar senha de
 * terceiros num formulário público) — geramos uma senha aleatória por
 * usuário aqui, devolvida em `generatedPasswords` pra a equipe MK repassar.
 */
export async function buildProvisionInputFromBriefing(
  leadId: string,
): Promise<{ input: ProvisionInput; generatedPasswords: GeneratedUserPassword[] }> {
  const response = await prisma.briefingResponse.findFirst({
    where: { leadId, type: 'TECNICO' },
    orderBy: { submittedAt: 'desc' },
  })
  if (!response) {
    throw Object.assign(new Error('Nenhuma ficha técnica preenchida para este lead'), { statusCode: 409 })
  }
  // templateId é uma referência solta (sem @relation, mesmo padrão do resto
  // do projeto) — busca o template à parte pra saber o fieldType de cada
  // resposta (a chave do JSON de respostas é o id do campo, não o tipo).
  const template = await prisma.briefingTemplate.findUnique({
    where: { id: response.templateId },
    include: { fields: true },
  })
  if (!template) {
    throw Object.assign(new Error('Template da ficha técnica não encontrado (foi excluído depois do envio)'), { statusCode: 409 })
  }

  const answers = JSON.parse(response.answers) as Record<string, unknown>
  return buildProvisionInput(template.fields, answers)
}

/** Botão "Auto configuração": monta o input a partir da ficha técnica e provisiona. */
export async function autoConfigure(leadId: string) {
  const { input, generatedPasswords } = await buildProvisionInputFromBriefing(leadId)
  const lead = await provisionTenant(leadId, input)
  return { lead, generatedPasswords }
}

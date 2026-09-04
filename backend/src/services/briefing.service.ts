import { randomBytes } from 'crypto'
import { prisma } from '../config/database'
import {
  CreateFieldInput,
  UpdateFieldInput,
  TECNICO_FIELD_TYPES,
  CADASTRO_FIELD_TYPES,
  courtsListValueSchema,
  businessHoursValueSchema,
  paymentFeesValueSchema,
  barProductsValueSchema,
  usersValueSchema,
  timePeriodsValueSchema,
  couponsValueSchema,
  barCategoriesValueSchema,
  businessInfoValueSchema,
  publicSlugValueSchema,
} from '../schemas/briefing.schema'
import * as pipelineService from './pipeline.service'
import * as pipelineProvisioningService from './pipeline-provisioning.service'

type FieldRow = { id: string; label: string; fieldType: string; options: string | null; required: boolean }

function badRequest(message: string) {
  return Object.assign(new Error(message), { statusCode: 400 })
}

function notFound(message: string) {
  return Object.assign(new Error(message), { statusCode: 404 })
}

// Os 8 tipos de TECNICO só fazem sentido num template TECNICO (viram bloco
// estruturado que alimenta o provisionamento); BUSINESS_INFO é o oposto — só
// faz sentido em CADASTRO (atualiza os dados do lead).
function assertFieldTypeAllowed(templateType: string, fieldType: string) {
  if ((TECNICO_FIELD_TYPES as readonly string[]).includes(fieldType) && templateType !== 'TECNICO') {
    throw badRequest(`O tipo de campo ${fieldType} só pode ser usado em templates do tipo TECNICO`)
  }
  if ((CADASTRO_FIELD_TYPES as readonly string[]).includes(fieldType) && templateType !== 'CADASTRO') {
    throw badRequest(`O tipo de campo ${fieldType} só pode ser usado em templates do tipo CADASTRO`)
  }
}

function parseOptions(field: FieldRow): string[] {
  if (!field.options) return []
  try {
    const parsed = JSON.parse(field.options)
    return Array.isArray(parsed) ? parsed.map(String) : []
  } catch {
    return []
  }
}

// Valida uma única resposta contra o fieldType do campo do template ativo.
// Tipos genéricos são validados no formato certo; os 4 tipos especiais são
// validados contra o shape estruturado que alimenta o provisionamento
// (mesmos schemas usados por pipeline.schema.ts/provisionSchema).
function validateFieldValue(field: FieldRow, raw: unknown): unknown {
  const label = field.label
  switch (field.fieldType) {
    case 'TEXT':
    case 'TEXTAREA':
      if (typeof raw !== 'string') throw badRequest(`${label}: valor deve ser texto`)
      return raw

    case 'NUMBER': {
      if (typeof raw === 'boolean' || raw === '' || raw === null || raw === undefined) {
        throw badRequest(`${label}: valor deve ser numérico`)
      }
      const n = typeof raw === 'number' ? raw : Number(raw)
      if (Number.isNaN(n)) throw badRequest(`${label}: valor deve ser numérico`)
      return n
    }

    case 'BOOLEAN':
      if (typeof raw !== 'boolean') throw badRequest(`${label}: valor deve ser verdadeiro/falso`)
      return raw

    case 'DATE': {
      if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        throw badRequest(`${label}: data deve estar no formato AAAA-MM-DD`)
      }
      if (Number.isNaN(new Date(`${raw}T00:00:00`).getTime())) {
        throw badRequest(`${label}: data inválida`)
      }
      return raw
    }

    case 'SELECT': {
      const options = parseOptions(field)
      if (typeof raw !== 'string' || !options.includes(raw)) {
        throw badRequest(`${label}: opção inválida`)
      }
      return raw
    }

    case 'MULTISELECT': {
      const options = parseOptions(field)
      if (!Array.isArray(raw) || raw.some((v) => typeof v !== 'string' || !options.includes(v))) {
        throw badRequest(`${label}: opções inválidas`)
      }
      return raw
    }

    case 'COURTS_LIST':
      return courtsListValueSchema.parse(raw)
    case 'BUSINESS_HOURS':
      return businessHoursValueSchema.parse(raw)
    case 'PAYMENT_FEES':
      return paymentFeesValueSchema.parse(raw)
    case 'BAR_PRODUCTS':
      return barProductsValueSchema.parse(raw)
    case 'USERS':
      return usersValueSchema.parse(raw)
    case 'TIME_PERIODS':
      return timePeriodsValueSchema.parse(raw)
    case 'COUPONS':
      return couponsValueSchema.parse(raw)
    case 'BAR_CATEGORIES':
      return barCategoriesValueSchema.parse(raw)
    case 'BUSINESS_INFO':
      return businessInfoValueSchema.parse(raw)
    case 'PUBLIC_SLUG':
      return publicSlugValueSchema.parse(raw)

    default:
      return raw
  }
}

// Um valor "presente": string vazia, null/undefined ou array vazio contam
// como "não preenchido" (relevante pra checar `required` de forma uniforme
// entre campos de texto e os de lista estruturada).
function hasValue(raw: unknown): boolean {
  if (raw === undefined || raw === null || raw === '') return false
  if (Array.isArray(raw) && raw.length === 0) return false
  return true
}

// ---------- Templates ----------

export async function listTemplates() {
  return prisma.briefingTemplate.findMany({
    include: { fields: { orderBy: { position: 'asc' } } },
    orderBy: { createdAt: 'desc' },
  })
}

export async function getTemplate(id: string) {
  const template = await prisma.briefingTemplate.findUnique({
    where: { id },
    include: { fields: { orderBy: { position: 'asc' } } },
  })
  if (!template) throw notFound('Template não encontrado')
  return template
}

// Novo template começa inativo — a equipe monta os campos antes de publicar
// (setTemplateActive é o único jeito de ativar, e garante o "só 1 ativo por
// type" abaixo).
export async function createTemplate(type: string, name: string) {
  return prisma.briefingTemplate.create({
    data: { type, name, active: false },
    include: { fields: true },
  })
}

export async function setTemplateActive(id: string, active: boolean) {
  const template = await getTemplate(id)
  if (active) {
    await prisma.$transaction([
      prisma.briefingTemplate.updateMany({
        where: { type: template.type, active: true, NOT: { id } },
        data: { active: false },
      }),
      prisma.briefingTemplate.update({ where: { id }, data: { active: true } }),
    ])
  } else {
    await prisma.briefingTemplate.update({ where: { id }, data: { active: false } })
  }
  return getTemplate(id)
}

export async function deleteTemplate(id: string) {
  await getTemplate(id)
  const responseCount = await prisma.briefingResponse.count({ where: { templateId: id } })
  if (responseCount > 0) {
    throw Object.assign(
      new Error('Este template já tem respostas de lead vinculadas — não pode ser excluído'),
      { statusCode: 409 },
    )
  }
  await prisma.briefingTemplate.delete({ where: { id } }) // fields cascateiam (onDelete: Cascade)
}

// Template ACTIVE do tipo, com os fields ordenados — usado pelo link
// público. Retorna null (não lança) quando nenhum template do tipo está
// publicado ainda, pra a página pública tolerar ausência de um dos dois.
export async function getActiveTemplate(type: string) {
  return prisma.briefingTemplate.findFirst({
    where: { type, active: true },
    include: { fields: { orderBy: { position: 'asc' } } },
  })
}

// ---------- Campos ----------

export async function addField(templateId: string, input: CreateFieldInput) {
  const template = await getTemplate(templateId)
  assertFieldTypeAllowed(template.type, input.fieldType)
  const last = await prisma.briefingField.findFirst({ where: { templateId }, orderBy: { position: 'desc' } })
  return prisma.briefingField.create({
    data: {
      templateId,
      position: (last?.position ?? -1) + 1,
      label: input.label,
      helpText: input.helpText,
      fieldType: input.fieldType,
      options: input.options ? JSON.stringify(input.options) : null,
      required: input.required ?? false,
    },
  })
}

export async function updateField(fieldId: string, input: UpdateFieldInput) {
  const field = await prisma.briefingField.findUnique({ where: { id: fieldId }, include: { template: true } })
  if (!field) throw notFound('Campo não encontrado')

  const nextFieldType = input.fieldType ?? field.fieldType
  assertFieldTypeAllowed(field.template.type, nextFieldType)

  const nextOptions = input.options !== undefined
    ? input.options
    : (field.options ? (JSON.parse(field.options) as string[]) : undefined)
  if ((nextFieldType === 'SELECT' || nextFieldType === 'MULTISELECT') && (!nextOptions || nextOptions.length === 0)) {
    throw badRequest('Informe as opções para campos do tipo seleção')
  }

  const data: Record<string, unknown> = {}
  if (input.label !== undefined) data.label = input.label
  if (input.helpText !== undefined) data.helpText = input.helpText
  if (input.fieldType !== undefined) data.fieldType = input.fieldType
  if (input.options !== undefined) data.options = JSON.stringify(input.options)
  if (input.required !== undefined) data.required = input.required

  return prisma.briefingField.update({ where: { id: fieldId }, data })
}

export async function deleteField(fieldId: string) {
  const field = await prisma.briefingField.findUnique({ where: { id: fieldId } })
  if (!field) throw notFound('Campo não encontrado')
  await prisma.briefingField.delete({ where: { id: fieldId } })
}

export async function reorderFields(templateId: string, fieldIds: string[]) {
  await getTemplate(templateId)
  const fields = await prisma.briefingField.findMany({ where: { templateId }, select: { id: true } })
  const idSet = new Set(fields.map((f) => f.id))
  if (fieldIds.length !== fields.length || !fieldIds.every((id) => idSet.has(id))) {
    throw badRequest('Lista de campos inválida — precisa conter exatamente os campos do template')
  }
  await prisma.$transaction(
    fieldIds.map((id, position) => prisma.briefingField.update({ where: { id }, data: { position } })),
  )
  return getTemplate(templateId)
}

// ---------- Respostas do lead ----------

export async function submitResponse(leadId: string, type: string, answers: Record<string, unknown>) {
  const lead = await pipelineService.getLead(leadId) // 404 se não existir; já traz contract/tenant

  // A ficha técnica só libera depois do contrato assinado — evita o cliente
  // preencher quadras/horários antes de fechar negócio.
  if (type === 'TECNICO' && lead.contract?.status !== 'SIGNED') {
    throw badRequest('O contrato ainda não foi assinado — a ficha técnica libera depois da assinatura')
  }

  const template = await getActiveTemplate(type)
  if (!template) throw notFound(`Nenhum template ativo para o tipo ${type}`)

  const cleanAnswers: Record<string, unknown> = {}
  for (const field of template.fields) {
    const raw = (answers as Record<string, unknown>)[field.id]
    if (!hasValue(raw)) {
      if (field.required) throw badRequest(`Campo obrigatório não preenchido: ${field.label}`)
      continue
    }
    cleanAnswers[field.id] = validateFieldValue(field, raw)
  }

  const response = await prisma.briefingResponse.create({
    data: {
      leadId,
      templateId: template.id,
      type: template.type,
      answers: JSON.stringify(cleanAnswers),
    },
  })

  // BUSINESS_INFO (só em CADASTRO) atualiza o lead direto e, assim que
  // respondido, cria a arena sozinho — sem precisar de nenhum clique manual.
  const businessInfoField = template.fields.find((f) => f.fieldType === 'BUSINESS_INFO')
  if (businessInfoField && cleanAnswers[businessInfoField.id]) {
    const info = cleanAnswers[businessInfoField.id] as {
      arenaName: string; contactName: string; email: string; phone: string; phone2?: string
      document: string; legalName: string; ownerName: string; address?: string
    }
    await prisma.pipelineLead.update({
      where: { id: leadId },
      data: {
        arenaName: info.arenaName,
        contactName: info.contactName,
        email: info.email,
        phone: info.phone,
        phone2: info.phone2,
        document: info.document,
        legalName: info.legalName,
        ownerName: info.ownerName,
        address: info.address,
      },
    })

    if (!lead.tenantId) {
      await pipelineProvisioningService.createTenantFromLead(leadId)
    }
  }

  return { ...response, answers: cleanAnswers }
}

export async function getResponses(leadId: string) {
  const responses = await prisma.briefingResponse.findMany({
    where: { leadId },
    orderBy: { submittedAt: 'desc' },
  })
  return responses.map((r) => ({ ...r, answers: JSON.parse(r.answers) as Record<string, unknown> }))
}

// ---------- Link público ----------

export async function generateBriefingToken(leadId: string) {
  const lead = await prisma.pipelineLead.findUnique({ where: { id: leadId }, select: { briefingToken: true } })
  if (!lead) throw notFound('Lead não encontrado')
  if (lead.briefingToken) return lead.briefingToken

  const token = randomBytes(6).toString('hex')
  await prisma.pipelineLead.update({ where: { id: leadId }, data: { briefingToken: token } })
  return token
}

export async function getLeadByBriefingToken(token: string) {
  const lead = await prisma.pipelineLead.findUnique({ where: { briefingToken: token } })
  if (!lead) throw notFound('Link de briefing inválido')
  return lead
}

// Dados da página pública de briefing: resumo do lead + os dois templates
// ativos (CADASTRO/TECNICO, cada um pode ainda não existir) + quais types o
// lead já respondeu (pra a página saber o que já foi enviado).
export async function getPublicBriefingData(token: string) {
  const lead = await getLeadByBriefingToken(token)
  const [cadastro, tecnico, responses, contract] = await Promise.all([
    getActiveTemplate('CADASTRO'),
    getActiveTemplate('TECNICO'),
    prisma.briefingResponse.findMany({ where: { leadId: lead.id }, select: { type: true } }),
    lead.contractId ? prisma.contract.findUnique({ where: { id: lead.contractId }, select: { status: true } }) : null,
  ])
  return {
    lead: { arenaName: lead.arenaName, contactName: lead.contactName },
    templates: { CADASTRO: cadastro, TECNICO: tecnico },
    answeredTypes: Array.from(new Set(responses.map((r) => r.type))),
    // Ficha técnica só libera depois do contrato assinado — a página pública
    // usa isso pra mostrar "aguardando assinatura" em vez do formulário.
    technicalUnlocked: contract?.status === 'SIGNED',
  }
}

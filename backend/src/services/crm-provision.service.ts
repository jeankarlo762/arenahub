import { z } from 'zod'
import { prisma } from '../config/database'
import * as tenantService from './tenant.service'
import { provisionSchema } from '../schemas/pipeline.schema'
import { buildProvisionInput, provisionTenantCore, GeneratedUserPassword } from './pipeline-provisioning.service'

export const crmProvisionBodySchema = z.object({
  customer: z.object({
    id: z.string(),
    name: z.string().min(1),
    contactName: z.string().nullable(),
    email: z.string().nullable(),
    phone: z.string().nullable(),
    document: z.string().nullable(),
    mrrValue: z.number(),
    setupFee: z.number(),
    tenantId: z.string().nullable(),
  }),
  fields: z.array(z.object({ id: z.string(), fieldType: z.string() })),
  answers: z.record(z.unknown()),
})

export type CrmProvisionBody = z.infer<typeof crmProvisionBodySchema>

function badRequest(message: string) {
  return Object.assign(new Error(message), { statusCode: 400, code: 'BAD_REQUEST' })
}

export function zodMessage(err: z.ZodError): string {
  return err.issues
    .map((i) => (i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message))
    .join('; ')
}

/**
 * Provisiona a arena de um cliente do CRM MK a partir das respostas do
 * briefing de configuração. Idempotente: reutiliza o tenant (por tenantId ou,
 * numa reexecução após falha, pelo e-mail) e o núcleo pula se já há quadras.
 */
export async function provisionFromCrm(body: CrmProvisionBody): Promise<{ tenantId: string; generatedPasswords: GeneratedUserPassword[] }> {
  const { customer } = body

  // 1) Monta e valida o input ANTES de criar qualquer coisa.
  let built: ReturnType<typeof buildProvisionInput>
  try {
    built = buildProvisionInput(body.fields, body.answers)
  } catch (err) {
    // Validações do builder (sem quadras / horário incompleto) viram 400 aqui.
    throw badRequest((err as Error).message)
  }
  const parsed = provisionSchema.safeParse(built.input)
  if (!parsed.success) throw badRequest(zodMessage(parsed.error))
  const input = parsed.data

  // 2) Resolve o tenant.
  let tenantId: string | null = null
  if (customer.tenantId) {
    const existing = await prisma.tenant.findUnique({ where: { id: customer.tenantId }, select: { id: true } })
    if (existing) tenantId = existing.id
  }
  if (!tenantId) {
    const email = customer.email?.trim()
    if (!email) throw badRequest('Cliente sem e-mail no cadastro')
    // Reexecução após falha (o CRM pode não ter gravado o tenantId ainda):
    // reaproveita o tenant ativo com este e-mail em vez de dar 409.
    const byEmail = await prisma.tenant.findUnique({ where: { email }, select: { id: true, active: true } })
    if (byEmail?.active) {
      tenantId = byEmail.id as string
    } else {
      const { tenant } = await tenantService.createOrReactivateTenant({
        name: customer.name,
        email,
        phone: customer.phone ?? undefined,
        mrrValue: customer.mrrValue,
        setupFee: customer.setupFee,
        document: customer.document,
        ownerName: customer.contactName,
      })
      tenantId = tenant.id as string
    }
  }

  if (!tenantId) throw badRequest('Não foi possível resolver a arena do cliente')

  // 3) Configuração (transação atômica, idempotente por court.count > 0).
  await provisionTenantCore(tenantId, input)

  return { tenantId, generatedPasswords: built.generatedPasswords }
}

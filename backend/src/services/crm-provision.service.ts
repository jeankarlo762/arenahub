import { z } from 'zod'
import { prisma } from '../shared/config/database'
import * as tenantService from './tenant.service'
import { provisionSchema } from '../schemas/provision.schema'
import { buildProvisionInput, provisionTenantCore, GeneratedUserPassword } from './tenant-provisioning.service'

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
  answers: z.record(z.string(), z.unknown()),
})

export type CrmProvisionBody = z.infer<typeof crmProvisionBodySchema>

function conflict(message: string) {
  return Object.assign(new Error(message), { statusCode: 409, code: 'CONFLICT' })
}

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
export async function provisionFromCrm(body: CrmProvisionBody): Promise<{ tenantId: string; generatedPasswords: GeneratedUserPassword[]; alreadyProvisioned: boolean }> {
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

  // Nenhum e-mail de usuário do briefing pode já existir em outra arena (login é único no sistema).
  const wanted = input.additionalUsers.map((u) => u.email.toLowerCase())
  const dup = new Set(wanted).size !== wanted.length
  if (dup) throw conflict('E-mail repetido na lista de usuários do briefing')
  if (wanted.length) {
    const taken = await prisma.user.findMany({
      where: { email: { in: wanted, mode: 'insensitive' }, ...(customer.tenantId ? { NOT: { tenantId: customer.tenantId } } : {}) },
      select: { email: true },
    })
    if (taken.length) throw conflict(`E-mail já usado por outra arena: ${taken.map((t) => t.email).join(', ')}`)
  }

  // 2) Resolve o tenant.
  let tenantId: string | null = null
  if (customer.tenantId) {
    const existing = await prisma.tenant.findUnique({ where: { id: customer.tenantId }, select: { id: true } })
    if (existing) tenantId = existing.id
  }
  if (!tenantId) {
    const email = customer.email?.trim()
    if (!email) throw badRequest('Cliente sem e-mail no cadastro')
    // Uma arena por e-mail de administrador: se já existe arena ativa com este e-mail, não cria outra.
    // (A reexecução após falha usa o tenantId devolvido no erro e gravado pelo CRM, não o e-mail.)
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

  if (!tenantId) throw badRequest('Não foi possível resolver a arena do cliente')

  // 3) Configuração (transação atômica, idempotente por court.count > 0).
  let core: { skipped: boolean }
  try {
    core = await provisionTenantCore(tenantId, input)
  } catch (err) {
    // Devolve o tenantId para o CRM gravar e a nova tentativa reaproveitar a mesma arena.
    throw Object.assign(err as Error, { tenantId })
  }

  // Reexecução num tenant já configurado: nada foi criado, então as senhas geradas agora não valem. Devolve vazio + o aviso,
  // para o CRM não trocar os logins corretos por senhas que não existem.
  return { tenantId, generatedPasswords: core.skipped ? [] : built.generatedPasswords, alreadyProvisioned: core.skipped }
}

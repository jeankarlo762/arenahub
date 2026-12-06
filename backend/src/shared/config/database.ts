import { PrismaClient, Prisma } from '@prisma/client'
import { getTenantId, getUnitId, getUser } from './tenant-context'
import { PERSON_NAME_FIELDS, formatPersonNameFields } from '../lib/person-name'

export const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
})

// Accepted by services that can optionally run inside a caller-managed
// interactive transaction (e.g. Pipeline provisioning) instead of the default
// singleton client — lets those write paths participate in one atomic commit.
export type Db = PrismaClient | Prisma.TransactionClient

// Models that are owned by a tenant and must be isolated. User, Tenant and
// PaymentFee are intentionally excluded (handled explicitly elsewhere).
const TENANT_MODELS = new Set<string>([
  'Court',
  'Schedule',
  'TimePeriod',
  'CourtPhoto',
  'CourtSlotPrice',
  'CourtBand',
  'Coupon',
  'CouponRedemption',
  'Promotion',
  'PromotionItem',
  'Booking',
  'BookingParticipant',
  'Payment',
  'Tournament',
  'TournamentTeam',
  'BarProduct',
  'BarProductPhoto',
  'BarOrder',
  'BarOrderItem',
  'BarCategory',
  'BarTransaction',
  'Client',
  'Rental',
  'RentalPayment',
  'Player',
  'Unit',
  'LandingPage',
  'LandingPageAsset',
  'LandingSiteFile',
  'FixedExpense',
  'WhatsAppMessage',
  'TournamentCoupon',
  'ManualEntry',
])

// Subconjunto de TENANT_MODELS que também carrega `unitId` (módulo de
// Unidades — arenas com mais de um local físico). Client/Coupon ficam de
// fora de propósito: valem em qualquer unidade do mesmo tenant.
const UNIT_MODELS = new Set<string>([
  'Court',
  'Schedule',
  'TimePeriod',
  'CourtPhoto',
  'CourtSlotPrice',
  'CourtBand',
  'Booking',
  'BookingParticipant',
  'Tournament',
  'TournamentTeam',
  'BarProduct',
  'BarProductPhoto',
  'BarOrder',
  'BarOrderItem',
  'BarCategory',
  'BarTransaction',
  'Rental',
  'RentalPayment',
  'Player',
  'FixedExpense',
  'TournamentCoupon',
  'ManualEntry',
])

function delegateFor(model: string) {
  const key = model.charAt(0).toLowerCase() + model.slice(1)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (prisma as any)[key]
}

/**
 * Automatic tenant isolation. Every read/write on a tenant-owned model is
 * scoped to the current request's tenant (from AsyncLocalStorage). Requests
 * without a tenant context (login, CRM integration, seed) pass through unscoped.
 *
 * Fail-closed: if a query forgets to filter, the tenant filter is injected
 * here, so cross-tenant data can never leak.
 */
prisma.$use(async (params, next) => {
  const tenantId = getTenantId()
  const model = params.model

  if (!tenantId || !model || !TENANT_MODELS.has(model)) {
    return next(params)
  }

  // unitId só entra quando o request selecionou uma unidade (header
  // x-unit-id, validado em authenticate) E o model participa do módulo de
  // Unidades. Ausente = sem filtro = visão agregada "todas as unidades".
  const unitId = UNIT_MODELS.has(model) ? getUnitId() : undefined
  const scope: { tenantId: string; unitId?: string } = unitId ? { tenantId, unitId } : { tenantId }

  const action = params.action
  const args = params.args ?? (params.args = {})

  switch (action) {
    case 'findUnique':
    case 'findUniqueOrThrow':
      // findUnique only accepts unique fields in `where`; rewrite to findFirst
      // so we can add the tenant/unit filter.
      params.action = action === 'findUnique' ? 'findFirst' : 'findFirstOrThrow'
      args.where = { ...(args.where ?? {}), ...scope }
      break

    case 'findFirst':
    case 'findFirstOrThrow':
    case 'findMany':
    case 'count':
    case 'aggregate':
    case 'groupBy':
    case 'updateMany':
    case 'deleteMany':
      args.where = { ...(args.where ?? {}), ...scope }
      break

    case 'create':
      args.data = { ...(args.data ?? {}), ...scope }
      break

    case 'createMany':
      if (Array.isArray(args.data)) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        args.data = args.data.map((d: any) => ({ ...d, ...scope }))
      } else {
        args.data = { ...(args.data ?? {}), ...scope }
      }
      break

    case 'update':
    case 'delete': {
      // `where` is a unique selector, so we can't append tenant/unit filters
      // to it. Verify ownership first, then run the original operation
      // untouched. One check covers both tenant and unit — no need for a
      // second pass, since `scope` already carries whichever of the two
      // apply to this request.
      const owned = await delegateFor(model).findFirst({
        where: { ...(args.where ?? {}), ...scope },
        select: { id: true },
      })
      if (!owned) {
        throw Object.assign(new Error('Registro não encontrado'), { statusCode: 404 })
      }
      break
    }

    case 'upsert':
      // where must remain a unique selector — do not inject the scope into it
      args.create = { ...(args.create ?? {}), ...scope }
      break

    default:
      break
  }

  return next(params)
})

// ─── Nomes de pessoa ───────────────────────────────────────────────────────
// Toda gravação de nome de pessoa (cliente, reserva, comanda, mensalista, usuário...) sai com a primeira
// letra de cada palavra maiúscula: "JOÃO DA SILVA" vira "João da Silva". Fica aqui, e não em cada
// service, para valer em todos os caminhos (link público, painel, CRM, scripts). Campos em
// shared/lib/person-name.ts.
prisma.$use(async (params, next) => {
  const model = params.model
  if (model && PERSON_NAME_FIELDS[model] && params.args) {
    const args = params.args
    switch (params.action) {
      case 'create':
      case 'update':
      case 'updateMany':
        formatPersonNameFields(model, args.data)
        break
      case 'createMany':
        if (Array.isArray(args.data)) args.data.forEach((d: Record<string, unknown>) => formatPersonNameFields(model, d))
        else formatPersonNameFields(model, args.data)
        break
      case 'upsert':
        formatPersonNameFields(model, args.create)
        formatPersonNameFields(model, args.update)
        break
      default:
        break
    }
  }
  return next(params)
})

// ─── Audit trail ───────────────────────────────────────────────────────────
// Records every create/update/delete on business models, capturing who did it
// (from the request context), what, where (entity) and when. Best-effort: a
// failure to write the audit log never breaks the original operation.

const AUDITABLE_MODELS = new Set<string>([
  'Court', 'Schedule', 'TimePeriod', 'CourtSlotPrice', 'Booking', 'Payment', 'Tournament', 'TournamentTeam',
  'Coupon', 'Promotion',
  'BarProduct', 'BarOrder', 'BarOrderItem', 'BarCategory', 'BarTransaction',
  'Client', 'Rental', 'RentalPayment', 'Player', 'User', 'Tenant', 'PaymentFee', 'Unit',
  'PipelineLead', 'Contract', 'MasterKey', 'LandingPage', 'FixedExpense',
])

const ENTITY_LABELS: Record<string, string> = {
  Court: 'Quadra', Schedule: 'Horário', TimePeriod: 'Faixa de horário', CourtSlotPrice: 'Horário individual',
  Coupon: 'Cupom', Promotion: 'Promoção',
  Booking: 'Agendamento', Payment: 'Pagamento',
  Tournament: 'Torneio', TournamentTeam: 'Time de torneio', BarProduct: 'Produto do bar',
  BarOrder: 'Comanda', BarOrderItem: 'Item de comanda', BarCategory: 'Categoria do bar',
  BarTransaction: 'Transação do bar', Client: 'Cliente', Rental: 'Locação',
  RentalPayment: 'Pagamento de locação', Player: 'Jogador', User: 'Usuário',
  Tenant: 'Arena', PaymentFee: 'Taxa de pagamento', Unit: 'Unidade', PipelineLead: 'Lead do Pipeline',
  Contract: 'Contrato', MasterKey: 'Chave mestra', LandingPage: 'Landing page', FixedExpense: 'Despesa fixa'
}

const ACTION_LABELS: Record<string, string> = {
  CREATE: 'criou', UPDATE: 'editou', DELETE: 'excluiu',
  UPDATE_MANY: 'editou em lote', DELETE_MANY: 'excluiu em lote', UPSERT: 'salvou',
}

function auditActionFor(action: string): string | null {
  switch (action) {
    case 'create':
    case 'createMany': return 'CREATE'
    case 'update': return 'UPDATE'
    case 'delete': return 'DELETE'
    case 'updateMany': return 'UPDATE_MANY'
    case 'deleteMany': return 'DELETE_MANY'
    case 'upsert': return 'UPSERT'
    default: return null
  }
}

prisma.$use(async (params, next) => {
  const result = await next(params)

  const model = params.model
  const auditAction = model ? auditActionFor(params.action) : null
  if (!model || model === 'AuditLog' || !auditAction || !AUDITABLE_MODELS.has(model)) {
    return result
  }

  try {
    const user = getUser()
    const entityLabel = ENTITY_LABELS[model] ?? model

    // Extract the affected record id when available
    const r = result as { id?: string; count?: number; tenantId?: unknown } | null
    let entityId: string | null = null
    if (r && typeof r === 'object' && 'id' in r && typeof r.id === 'string') {
      entityId = r.id
    }

    // Ações fora de um request tenant-scoped (agendadores em background,
    // operações da integração CRM sobre dados de um tenant) não têm tenantId no
    // contexto — recupera do registro afetado para a ação continuar visível
    // na trilha de auditoria daquele tenant em vez de gravar tenantId: null.
    let tenantId = getTenantId() ?? null
    if (!tenantId) {
      const argsData = params.args?.data as { tenantId?: unknown } | { tenantId?: unknown }[] | undefined
      const argsWhere = params.args?.where as { tenantId?: unknown } | undefined
      const fallback =
        (typeof r?.tenantId === 'string' ? r.tenantId : undefined) ??
        (Array.isArray(argsData) ? argsData[0]?.tenantId : argsData?.tenantId) ??
        argsWhere?.tenantId
      if (typeof fallback === 'string') tenantId = fallback
    }

    const who = user?.name ?? 'Sistema'
    const verb = ACTION_LABELS[auditAction] ?? auditAction.toLowerCase()
    const countSuffix = r && typeof r === 'object' && typeof r.count === 'number' ? ` (${r.count} registro(s))` : ''
    const summary = `${who} ${verb} ${entityLabel}${countSuffix}`

    // Usa `next(...)` em vez de `prisma.auditLog.create(...)` — dentro de uma
    // transação interativa ($transaction(async (tx) => ...)), a operação
    // original roda através de `tx`, que segura a conexão/lock da transação.
    // Gravar via `prisma.auditLog.create` chamaria o client GLOBAL (fora da
    // tx), competindo pela mesma conexão/lock enquanto a transação ainda
    // está aberta — em SQLite isso trava até estourar o timeout da
    // transação; em Postgres o AuditLog gravado assim sobrevive mesmo se a
    // transação principal der rollback (fica órfão/inconsistente). `next`
    // reaproveita o mesmo client (tx ou global) que disparou a operação.
    await next({
      model: 'AuditLog',
      action: 'create',
      args: {
        data: {
          tenantId,
          userId: user?.id ?? null,
          userName: user?.name ?? null,
          userEmail: user?.email ?? null,
          userRole: user?.role ?? null,
          action: auditAction,
          entity: model,
          entityId,
          summary,
        },
      },
      dataPath: [],
      runInTransaction: params.runInTransaction,
    })
  } catch (err) {
    // Never let an audit failure break the real operation — mas registra no log
    console.error('[audit] falha ao gravar trilha de auditoria:', err)
  }

  return result
})

export { Prisma }

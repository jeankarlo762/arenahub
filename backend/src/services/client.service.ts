import { prisma } from '../shared/config/database'
import { CreateClientInput, UpdateClientInput } from '../schemas/client.schema'
import { brPhoneKey, samePhone } from '../shared/lib/phone'

// Normaliza telefone para dígitos apenas — mesmo padrão usado em
// auth.controller.ts (User.phone) pra ter uma forma "canônica" independente
// de máscara/formatação (espaços, parênteses, traços).
function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '')
}

// Divide "Fulano de Tal" em firstName/lastName — mesmo padrão do
// auto-cadastro em public.routes.ts. Quando não dá pra separar (nome vazio
// ou com uma palavra só), tudo vai pro firstName.
function splitCustomerName(name: string | null | undefined): { firstName: string; lastName: string } {
  const trimmed = (name ?? '').trim()
  if (!trimmed) return { firstName: 'Cliente', lastName: '' }
  const [firstName, ...rest] = trimmed.split(/\s+/)
  return { firstName, lastName: rest.join(' ') }
}

export interface ListClientsParams {
  search?: string
  page?: number
  pageSize?: number
}

export interface PaginatedResult<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

type ClientRecord = Awaited<ReturnType<typeof prisma.client.findMany>>[number]

// clientId (see findOrCreateClientByPhone below) is only populated going
// forward and only best-effort, so historical bookings/orders still can't be
// relied on to carry it — stats keep matching by name+phone here, computed
// in bulk instead of N+1 calls to getClientHistory.
async function attachStats(clients: ClientRecord[]) {
  if (clients.length === 0) return []

  const [bookings, orders] = await Promise.all([
    prisma.booking.findMany({
      where: { status: { not: 'CANCELLED' }, source: { not: 'RENTAL' } },
      select: { customerName: true, customerPhone: true, totalPrice: true },
    }),
    prisma.barOrder.findMany({
      where: { status: 'CLOSED' },
      select: { customerName: true, total: true },
    }),
  ])

  return clients.map((client) => {
    const nameQuery = `${client.firstName} ${client.lastName}`.trim()
    const clientBookings = bookings.filter((b) =>
      client.phone ? samePhone(b.customerPhone, client.phone) : b.customerName === nameQuery,
    )
    const clientOrders = orders.filter((o) => o.customerName === nameQuery)
    const totalSpent =
      clientBookings.reduce((s, b) => s + Number(b.totalPrice), 0) +
      clientOrders.reduce((s, o) => s + Number(o.total), 0)

    return {
      ...client,
      totalSpent,
      totalBookings: clientBookings.length,
      totalOrders: clientOrders.length,
    }
  })
}

export async function listClients(params: ListClientsParams = {}) {
  const { search, page, pageSize } = params

  const where = search
    ? {
        OR: [
          { firstName: { contains: search, mode: 'insensitive' as const } },
          { lastName: { contains: search, mode: 'insensitive' as const } },
          { phone: { contains: search } },
        ],
      }
    : undefined
  const orderBy = [{ firstName: 'asc' as const }, { lastName: 'asc' as const }]

  // Sem `page`/`pageSize` na query: mantém o comportamento legado (array
  // completo, sem paginar) para não quebrar o frontend existente.
  if (page === undefined && pageSize === undefined) {
    const clients = await prisma.client.findMany({ where, orderBy })
    return attachStats(clients)
  }

  const currentPage = page ?? 1
  const currentPageSize = pageSize ?? 20

  const [total, clients] = await Promise.all([
    prisma.client.count({ where }),
    prisma.client.findMany({
      where,
      orderBy,
      skip: (currentPage - 1) * currentPageSize,
      take: currentPageSize,
    }),
  ])

  return {
    items: await attachStats(clients),
    total,
    page: currentPage,
    pageSize: currentPageSize,
  }
}

export async function getClient(id: string) {
  const client = await prisma.client.findUnique({ where: { id } })
  if (!client) throw Object.assign(new Error('Cliente não encontrado'), { statusCode: 404 })
  return client
}

// Cliente já cadastrado com o mesmo telefone (ignora formatação, 55 e 9º dígito).
async function findClientByPhone(phone: string, excludeId?: string) {
  const digits = normalizePhone(phone)
  if (!digits) return null
  const tail = (brPhoneKey(phone) ?? digits).slice(-4)
  const candidates = await prisma.client.findMany({
    where: { phone: { contains: tail }, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true, firstName: true, lastName: true, phone: true },
  })
  return candidates.find((c) => samePhone(c.phone, phone)) ?? null
}

async function assertPhoneNotInUse(phone: string | undefined, excludeId?: string) {
  if (!phone) return
  const dup = await findClientByPhone(phone, excludeId)
  if (dup) {
    const name = `${dup.firstName} ${dup.lastName}`.trim()
    throw Object.assign(new Error(`Já existe um cliente com este telefone: ${name}`), { statusCode: 409 })
  }
}

export async function createClient(input: CreateClientInput) {
  await assertPhoneNotInUse(input.phone)
  return prisma.client.create({ data: { ...input, lastName: input.lastName ?? '' } })
}

export async function updateClient(id: string, input: UpdateClientInput) {
  await getClient(id)
  await assertPhoneNotInUse(input.phone, id)
  return prisma.client.update({ where: { id }, data: input })
}

export async function deleteClient(id: string) {
  await getClient(id)
  const activeRentals = await prisma.rental.count({ where: { clientId: id, active: true } })
  if (activeRentals > 0)
    throw Object.assign(new Error('Cliente possui locações ativas e não pode ser excluído'), { statusCode: 409 })
  return prisma.client.delete({ where: { id } })
}

/**
 * Casa (ou cria) um Client pelo telefone, pra vincular Booking/BarOrder ao
 * cliente via clientId (sem isso o histórico só existe por comparação de
 * nome/telefone em texto, como attachStats/getClientHistory fazem acima).
 *
 * Busca exata por {tenantId, phone} — telefone normalizado (só dígitos,
 * mesmo padrão de auth.controller.ts) pra não depender de como foi digitado.
 * Se não achar, cria um Client novo com esse telefone e o nome informado
 * (dividido em firstName/lastName; tudo em firstName quando não dá pra
 * separar) e retorna o id do cliente novo.
 *
 * Retorna `null` quando o telefone vier vazio/nulo — sem telefone não tem
 * como casar nem faz sentido criar um cadastro novo (é a própria chave de
 * matching). Chamadores devem tratar isso como best-effort: um erro aqui
 * nunca deve impedir a criação do Booking/BarOrder em si.
 */
// Reservas em lote (vários horários/quadras) chamam isto em paralelo para o mesmo
// telefone: sem fila, todas achariam "não existe" e criariam clientes duplicados.
const phoneLocks = new Map<string, Promise<unknown>>()

export async function findOrCreateClientByPhone(
  tenantId: string | null | undefined,
  phone: string | null | undefined,
  name: string | null | undefined,
): Promise<string | null> {
  const normalizedPhone = phone ? normalizePhone(phone) : ''
  if (!normalizedPhone) return null

  const lockKey = `${tenantId ?? ''}|${brPhoneKey(phone) ?? normalizedPhone}`
  const previous = phoneLocks.get(lockKey) ?? Promise.resolve()
  const run = previous.catch(() => undefined).then(() => findOrCreateClientUnlocked(tenantId, normalizedPhone, name))
  phoneLocks.set(lockKey, run)
  try {
    return await run
  } finally {
    if (phoneLocks.get(lockKey) === run) phoneLocks.delete(lockKey)
  }
}

async function findOrCreateClientUnlocked(
  tenantId: string | null | undefined,
  normalizedPhone: string,
  name: string | null | undefined,
): Promise<string | null> {

  const tid = tenantId ?? null

  // Casa pelo telefone ignorando formatação, o 55 e o 9º dígito: (48) 99908-7963,
  // 4899087963 e +55 48 99908-7963 são o mesmo cliente. O banco guarda o texto como
  // foi digitado, então busca candidatos pelos 4 últimos dígitos e confere em código.
  const tail = normalizedPhone.slice(-4)
  const candidates = await prisma.client.findMany({
    where: { tenantId: tid, phone: { contains: tail } },
    select: { id: true, phone: true },
    orderBy: { createdAt: 'asc' },
  })
  const existing = candidates.find((c) => samePhone(c.phone, normalizedPhone))
  if (existing) return existing.id

  const { firstName, lastName } = splitCustomerName(name)
  const created = await prisma.client.create({
    data: { tenantId: tid, firstName, lastName, phone: normalizedPhone },
    select: { id: true },
  })
  return created.id
}

export async function getClientHistory(id: string) {
  const client = await getClient(id)

  // Match bookings by phone when available, otherwise exact name
  const nameQuery = `${client.firstName} ${client.lastName}`.trim()
  // Com telefone: agendamentos vinculados ao cliente OU com o mesmo telefone (ignorando
  // formatação, 55 e 9º dígito) — candidatos pelos 4 últimos dígitos, conferidos em código.
  const phoneTail = (brPhoneKey(client.phone) ?? normalizePhone(client.phone ?? '')).slice(-4)
  const candidates = await prisma.booking.findMany({
    where: client.phone
      ? { OR: [{ clientId: client.id }, ...(phoneTail.length === 4 ? [{ customerPhone: { contains: phoneTail } }] : [])] }
      : { customerName: nameQuery },
    include: { court: { select: { name: true } } },
    orderBy: { date: 'desc' },
  })
  const bookings = (
    client.phone
      ? candidates.filter((b) => b.clientId === client.id || samePhone(b.customerPhone, client.phone))
      : candidates
  ).slice(0, 50)

  // Match bar orders by exact name (BarOrder has no phone field)
  const orders = await prisma.barOrder.findMany({
    where: { customerName: nameQuery },
    orderBy: { createdAt: 'desc' },
    take: 50,
  })

  const totalBookings = bookings.filter((b) => b.status !== 'CANCELLED' && b.source !== 'RENTAL').reduce((s, b) => s + Number(b.totalPrice), 0)
  const totalOrders = orders.filter((o) => o.status === 'CLOSED').reduce((s, o) => s + Number(o.total), 0)

  return {
    client,
    bookings: bookings.map((b) => ({
      id: b.id,
      date: b.date.toISOString().slice(0, 10),
      startTime: b.startTime,
      endTime: b.endTime,
      courtName: b.court.name,
      totalPrice: Number(b.totalPrice),
      status: b.status,
    })),
    orders: orders.map((o) => ({
      id: o.id,
      number: o.number,
      total: Number(o.total),
      paymentMethod: o.paymentMethod,
      createdAt: o.createdAt.toISOString().slice(0, 10),
      status: o.status,
    })),
    totalSpent: totalBookings + totalOrders,
    totalBookings: bookings.length,
    totalOrders: orders.length,
  }
}

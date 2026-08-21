import { prisma } from '../config/database'
import { CreateClientInput, UpdateClientInput } from '../schemas/client.schema'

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

// Bookings/orders link to clients by name+phone (no clientId FK), so stats
// are computed in bulk here instead of N+1 calls to getClientHistory.
async function attachStats(clients: ClientRecord[]) {
  if (clients.length === 0) return []

  const [bookings, orders] = await Promise.all([
    prisma.booking.findMany({
      where: { status: { not: 'CANCELLED' } },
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
      client.phone ? b.customerPhone === client.phone : b.customerName === nameQuery,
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

export async function createClient(input: CreateClientInput) {
  return prisma.client.create({ data: input })
}

export async function updateClient(id: string, input: UpdateClientInput) {
  await getClient(id)
  return prisma.client.update({ where: { id }, data: input })
}

export async function deleteClient(id: string) {
  await getClient(id)
  const activeRentals = await prisma.rental.count({ where: { clientId: id, active: true } })
  if (activeRentals > 0)
    throw Object.assign(new Error('Cliente possui locações ativas e não pode ser excluído'), { statusCode: 409 })
  return prisma.client.delete({ where: { id } })
}

export async function getClientHistory(id: string) {
  const client = await getClient(id)

  // Match bookings by phone when available, otherwise exact name
  const nameQuery = `${client.firstName} ${client.lastName}`.trim()
  const bookings = await prisma.booking.findMany({
    where: client.phone ? { customerPhone: client.phone } : { customerName: nameQuery },
    include: { court: { select: { name: true } } },
    orderBy: { date: 'desc' },
    take: 50,
  })

  // Match bar orders by exact name (BarOrder has no phone field)
  const orders = await prisma.barOrder.findMany({
    where: { customerName: nameQuery },
    orderBy: { createdAt: 'desc' },
    take: 50,
  })

  const totalBookings = bookings.filter((b) => b.status !== 'CANCELLED').reduce((s, b) => s + Number(b.totalPrice), 0)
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

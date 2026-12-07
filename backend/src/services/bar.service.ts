import { logger } from '../shared/config/logger'
import { prisma, Db, Prisma } from '../shared/config/database'
import { findOrCreateClientByPhone } from './client.service'
import { getTenantId, getUnitId } from '../shared/config/tenant-context'
import { lowestFreeNumber } from '../utils/order-number'
import { loadBarReceipts } from './bar-receipts.service'
import { toCents, fromCents, remainingCents, closingPaymentMethod, applyAdjustment } from '../utils/order-payment'
import {
  CreateProductInput,
  UpdateProductInput,
  CreateOrderInput,
  UpdateOrderInput,
  AddItemInput,
  OrdersReportFilters,
} from '../schemas/bar.schema'
import { formatBRL } from '../shared/lib/money'

// ─── Categories ──────────────────────────────────────────────────────────────

export async function listCategories() {
  return prisma.barCategory.findMany({ orderBy: { name: 'asc' } })
}

export async function createCategory(name: string, client: Db = prisma) {
  return client.barCategory.create({ data: { name } })
}

export async function deleteCategory(id: string) {
  const cat = await prisma.barCategory.findUnique({ where: { id } })
  if (!cat) throw Object.assign(new Error('Categoria não encontrada'), { statusCode: 404 })
  // Remove category from products that use it
  await prisma.barProduct.updateMany({ where: { category: cat.name }, data: { category: null } })
  return prisma.barCategory.delete({ where: { id } })
}

// ─── Products ────────────────────────────────────────────────────────────────

export async function listProducts(activeOnly?: boolean) {
  return prisma.barProduct.findMany({
    where: activeOnly !== undefined ? { active: activeOnly } : undefined,
    orderBy: [{ category: 'asc' }, { name: 'asc' }],
    include: { photo: { select: { id: true } } },
  })
}

export async function getProduct(id: string) {
  const p = await prisma.barProduct.findUnique({ where: { id }, include: { photo: { select: { id: true } } } })
  if (!p) throw Object.assign(new Error('Produto não encontrado'), { statusCode: 404 })
  return p
}

// Resolves a legacy `category` string to a real BarCategory row, creating it
// on first use. Runs against the same client the caller is using (tx-aware)
// so it participates in the caller's transaction when one is in flight.
async function resolveCategoryId(name: string, client: Db): Promise<string> {
  const trimmed = name.trim()
  const existing = await client.barCategory.findFirst({ where: { name: trimmed } })
  if (existing) return existing.id
  try {
    const created = await client.barCategory.create({ data: { name: trimmed } })
    return created.id
  } catch (err) {
    // Another concurrent request created the same category in the meantime.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      const raceWinner = await client.barCategory.findFirst({ where: { name: trimmed } })
      if (raceWinner) return raceWinner.id
    }
    throw err
  }
}

export async function createProduct(input: CreateProductInput, client: Db = prisma) {
  const categoryId = input.category ? await resolveCategoryId(input.category, client) : undefined
  return client.barProduct.create({
    data: { ...input, ...(categoryId ? { categoryId } : {}) },
  })
}

export async function updateProduct(id: string, input: UpdateProductInput) {
  await getProduct(id)
  const categoryId = input.category ? await resolveCategoryId(input.category, prisma) : undefined
  return prisma.barProduct.update({
    where: { id },
    data: { ...input, ...(categoryId ? { categoryId } : {}) },
  })
}

export async function deleteProduct(id: string) {
  await getProduct(id)
  const used = await prisma.barOrderItem.findFirst({ where: { productId: id } })
  if (used) {
    return prisma.barProduct.update({ where: { id }, data: { active: false } })
  }
  return prisma.barProduct.delete({ where: { id } })
}

// ─── Foto do produto ─────────────────────────────────────────────────────────
// Guardada no próprio banco (bytea), mesmo padrão de CourtPhoto — o deploy
// não tem disco persistente. Só o id trafega no produto; os bytes saem pela
// rota pública /api/public/bar-product-photos/:id, que o <img> consome direto.

export const MAX_PRODUCT_PHOTO_BYTES = 3 * 1024 * 1024
const ALLOWED_PRODUCT_PHOTO_MIME = ['image/jpeg', 'image/png', 'image/webp']

export async function setProductPhoto(productId: string, input: { data: string; mimeType: string }) {
  await getProduct(productId)

  if (!ALLOWED_PRODUCT_PHOTO_MIME.includes(input.mimeType)) {
    throw Object.assign(new Error('Formato inválido. Use JPG, PNG ou WEBP'), { statusCode: 400 })
  }

  const buffer = Buffer.from(input.data, 'base64')
  if (buffer.length === 0) {
    throw Object.assign(new Error('Arquivo vazio'), { statusCode: 400 })
  }
  if (buffer.length > MAX_PRODUCT_PHOTO_BYTES) {
    throw Object.assign(new Error('Imagem muito grande (máximo 3 MB)'), { statusCode: 400 })
  }

  // Produto tem no máximo uma foto — apaga a anterior e cria uma nova (em vez
  // de dar update na linha existente) pra trocar de id. A rota pública serve
  // essas bytes com Cache-Control: immutable — sobrescrever os bytes de um id
  // já visto deixaria quem já visitou preso na foto antiga pra sempre.
  await prisma.barProductPhoto.deleteMany({ where: { productId } })
  const photo = await prisma.barProductPhoto.create({
    data: { productId, mimeType: input.mimeType, data: buffer },
    select: { id: true, mimeType: true, createdAt: true },
  })
  return photo
}

export async function removeProductPhoto(productId: string) {
  await getProduct(productId)
  await prisma.barProductPhoto.deleteMany({ where: { productId } })
}

/** Bytes da foto — usada pela rota pública, sem contexto de tenant. */
export async function getProductPhotoRaw(photoId: string) {
  return prisma.barProductPhoto.findUnique({
    where: { id: photoId },
    select: { mimeType: true, data: true },
  })
}

// ─── Orders ──────────────────────────────────────────────────────────────────

export async function listOrders(status?: string) {
  return prisma.barOrder.findMany({
    where: status ? { status } : undefined,
    include: {
      items: {
        include: { product: true },
        orderBy: { createdAt: 'asc' },
      },
    },
    orderBy: [{ status: 'asc' }, { number: 'desc' }],
  })
}

export async function getOrder(id: string) {
  const order = await prisma.barOrder.findUnique({
    where: { id },
    include: {
      items: {
        include: { product: true },
        orderBy: { createdAt: 'asc' },
      },
      // Recebimentos (parciais ou não) — o ticket mostra cada um.
      transactions: { orderBy: { createdAt: 'asc' } },
    },
  })
  if (!order) throw Object.assign(new Error('Comanda não encontrada'), { statusCode: 404 })
  return order
}

// ─── Numeração automática ────────────────────────────────────────────────────
// O número da comanda é escolhido pelo sistema (menor número livre entre as
// comandas ABERTAS — ver utils/order-number.ts); ninguém digita nem altera.
// Duas aberturas simultâneas não podem pegar o mesmo número: a escolha e o
// INSERT rodam numa transação que segura um advisory lock por arena/unidade,
// então a segunda espera a primeira gravar antes de calcular o próximo livre.
// (As queries dentro da transação continuam passando pelo filtro automático
// de tenant/unidade de config/database.ts.)
async function withOrderNumber<T>(
  work: (tx: Prisma.TransactionClient, nextNumber: (preferred?: number) => Promise<number>) => Promise<T>,
): Promise<T> {
  const lockKey = `bar-order-number:${getTenantId() ?? 'none'}:${getUnitId() ?? 'all'}`
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`
    const nextNumber = async (preferred?: number) => {
      const open = await tx.barOrder.findMany({ where: { status: 'OPEN' }, select: { number: true } })
      const used = open.map((o) => o.number)
      // Reabrir uma comanda tenta manter o número antigo, se ele estiver livre.
      if (preferred && preferred > 0 && !used.includes(preferred)) return preferred
      return lowestFreeNumber(used)
    }
    return work(tx, nextNumber)
  })
}

export async function createOrder(input: CreateOrderInput) {
  // Vincula o cliente pelo telefone, se informado (best-effort): um erro
  // aqui não pode impedir a abertura da comanda, só segue sem clientId.
  let clientId: string | null = null
  if (input.customerPhone) {
    try {
      clientId = await findOrCreateClientByPhone(getTenantId() ?? null, input.customerPhone, input.customerName)
    } catch (err) {
      logger.error({ err }, '[BarOrder] Erro ao vincular cliente pelo telefone')
    }
  }

  return withOrderNumber(async (tx, nextNumber) =>
    tx.barOrder.create({
      data: {
        number: await nextNumber(),
        customerName: input.customerName,
        clientId,
        notes: input.notes,
      },
      include: { items: { include: { product: true } } },
    }),
  )
}

export async function updateOrder(id: string, input: UpdateOrderInput) {
  const order = await getOrder(id)
  if (order.status === 'CLOSED' || order.status === 'CANCELLED') {
    throw Object.assign(new Error('Comanda encerrada não pode ser alterada'), { statusCode: 409 })
  }
  return prisma.barOrder.update({
    where: { id },
    data: input,
    include: { items: { include: { product: true } } },
  })
}

const ORDER_STATUS_TRANSITIONS: Record<string, string[]> = {
  OPEN: ['CLOSED', 'CANCELLED'],
  CLOSED: ['OPEN'],
  CANCELLED: [],
}

export async function updateOrderStatus(id: string, status: string, paymentMethod?: string) {
  const order = await getOrder(id)
  if (!ORDER_STATUS_TRANSITIONS[order.status]?.includes(status)) {
    throw Object.assign(new Error(`Não é possível mudar a comanda de ${order.status} para ${status}`), { statusCode: 409 })
  }

  if (status === 'OPEN' && order.status === 'CLOSED') {
    // Reabrir mantém o número se ele estiver livre; se outra comanda aberta
    // já usa esse número, a reaberta recebe o próximo número livre.
    return withOrderNumber(async (tx, nextNumber) =>
      tx.barOrder.update({
        where: { id },
        data: { status, number: await nextNumber(order.number) },
        include: { items: { include: { product: true } } },
      }),
    )
  }

  // When closing (paying), create a BarTransaction for the unpaid remainder
  if (status === 'CLOSED' && paymentMethod) {
    const payingNow = order.total.minus(order.paidAmount)

    if (payingNow.greaterThan(0)) {
      const tenantId = (order as { tenantId?: string }).tenantId ?? null
      await prisma.barTransaction.create({
        data: {
          orderId: id,
          amount: payingNow,
          paymentMethod,
          ...(tenantId ? { tenantId } : {}),
        },
      })
    }

    // Comanda paga em partes com formas diferentes fica como MIXED.
    const methods = [...order.transactions.map((t) => t.paymentMethod), ...(payingNow.greaterThan(0) ? [paymentMethod] : [])]
    return prisma.barOrder.update({
      where: { id },
      data: { status, paymentMethod: closingPaymentMethod(methods) ?? paymentMethod, paidAmount: order.total },
      include: { items: { include: { product: true } } },
    })
  }

  return prisma.barOrder.update({
    where: { id },
    data: { status, ...(paymentMethod ? { paymentMethod } : {}) },
    include: { items: { include: { product: true } } },
  })
}

export async function addItem(orderId: string, input: AddItemInput) {
  const order = await getOrder(orderId)
  if (order.status === 'CLOSED' || order.status === 'CANCELLED') {
    throw Object.assign(new Error('Comanda encerrada não pode ser editada'), { statusCode: 409 })
  }

  const product = await getProduct(input.productId)
  if (!product.active) {
    throw Object.assign(new Error('Produto inativo'), { statusCode: 409 })
  }
  if (product.stockQuantity != null && product.stockQuantity < input.quantity) {
    throw Object.assign(new Error('Estoque insuficiente'), { statusCode: 409 })
  }

  const unitPrice = product.price
  const subtotal = unitPrice.times(input.quantity)

  await prisma.$transaction([
    prisma.barOrderItem.create({
      data: {
        orderId,
        productId: input.productId,
        quantity: input.quantity,
        unitPrice,
        subtotal,
      },
    }),
    prisma.barOrder.update({
      where: { id: orderId },
      data: { total: { increment: subtotal } },
    }),
    ...(product.stockQuantity != null
      ? [prisma.barProduct.update({
          where: { id: input.productId },
          data: { stockQuantity: { decrement: input.quantity } },
        })]
      : []),
  ])

  return getOrder(orderId)
}

export async function getTopClients() {
  const rows = await prisma.barOrder.groupBy({
    by: ['customerName'],
    where: { status: 'CLOSED' },
    _sum: { total: true },
    _count: { id: true },
    orderBy: { _sum: { total: 'desc' } },
    take: 10,
  })
  return rows.map((r) => ({
    customerName: r.customerName,
    total: Number(r._sum.total ?? 0),
    orderCount: r._count.id,
  }))
}

export async function getBarStats(startDate: string, endDate: string) {
  // Horário de negócio fixo em -03:00 (Brasil não observa horário de verão
  // desde 2019) — evita que a virada do dia dependa do fuso do processo Node.
  const start = new Date(startDate + 'T00:00:00-03:00')
  const end = new Date(endDate + 'T23:59:59-03:00')

  // Recebimentos (BarTransaction), só a parte de PRODUTO — a vaga do
  // rotativo lançada na comanda conta como receita de quadra, não de bar.
  const receipts = await loadBarReceipts({ gte: start, lte: end })
  const transactions = receipts
    .filter((r) => r.productPart > 0)
    .map((r) => ({ amount: r.productPart, paymentMethod: r.paymentMethod, createdAt: r.createdAt, orderId: r.orderId }))

  // Fall back to CLOSED orders without transactions (legacy data)
  const ordersWithTx = new Set(receipts.map((t) => t.orderId))
  const legacyOrders = await prisma.barOrder.findMany({
    where: {
      status: 'CLOSED',
      createdAt: { gte: start, lte: end },
      id: { notIn: [...ordersWithTx] },
    },
    select: { id: true, total: true, createdAt: true, paymentMethod: true, items: { select: { quantity: true } } },
  })

  const revenue =
    transactions.reduce((s, t) => s + Number(t.amount), 0) +
    legacyOrders.reduce((s, o) => s + Number(o.total), 0)

  const orderCount = new Set([...transactions.map((t) => t.orderId), ...legacyOrders.map((o) => o.id)]).size

  const orders = await prisma.barOrder.findMany({
    where: { status: 'CLOSED', createdAt: { gte: start, lte: end } },
    select: { items: { select: { quantity: true } } },
  })
  const itemCount = orders.reduce((s, o) => s + o.items.reduce((is, i) => is + i.quantity, 0), 0)
  const avgTicket = orderCount > 0 ? revenue / orderCount : 0

  const byDay: Record<string, { revenue: number; count: number }> = {}
  for (const t of transactions) {
    const d = t.createdAt.toISOString().slice(0, 10)
    if (!byDay[d]) byDay[d] = { revenue: 0, count: 0 }
    byDay[d].revenue += Number(t.amount)
    byDay[d].count += 1
  }
  for (const o of legacyOrders) {
    const d = o.createdAt.toISOString().slice(0, 10)
    if (!byDay[d]) byDay[d] = { revenue: 0, count: 0 }
    byDay[d].revenue += Number(o.total)
    byDay[d].count += 1
  }

  const daily: { date: string; revenue: number; count: number }[] = []
  const cursor = new Date(start)
  while (cursor <= end) {
    const key = cursor.toISOString().slice(0, 10)
    daily.push({ date: key, ...(byDay[key] ?? { revenue: 0, count: 0 }) })
    cursor.setDate(cursor.getDate() + 1)
  }

  const topProductsRaw = await prisma.barOrderItem.groupBy({
    by: ['productId'],
    where: { order: { status: 'CLOSED', createdAt: { gte: start, lte: end } } },
    _sum: { quantity: true, subtotal: true },
    orderBy: { _sum: { quantity: 'desc' } },
    take: 10,
  })
  const productIds = topProductsRaw.map((p) => p.productId)
  const products = productIds.length
    ? await prisma.barProduct.findMany({ where: { id: { in: productIds } } })
    : []
  const topProducts = topProductsRaw.map((p) => {
    const prod = products.find((pr) => pr.id === p.productId)
    const salePrice = Number(prod?.price ?? 0)
    const costPrice = Number(prod?.costPrice ?? 0)
    const margin = salePrice > 0 ? ((salePrice - costPrice) / salePrice) * 100 : 0
    return {
      productId: p.productId,
      name: prod?.name ?? '',
      quantity: p._sum.quantity ?? 0,
      revenue: Number(p._sum.subtotal ?? 0),
      costPrice,
      salePrice,
      margin,
    }
  })

  const byMargin = [...topProducts].sort((a, b) => b.margin - a.margin)

  // Payment methods: combine transactions + legacy orders
  const methodMap: Record<string, { count: number; total: number }> = {}
  for (const t of transactions) {
    const m = t.paymentMethod
    if (!methodMap[m]) methodMap[m] = { count: 0, total: 0 }
    methodMap[m].count += 1
    methodMap[m].total += Number(t.amount)
  }
  for (const o of legacyOrders) {
    const m = o.paymentMethod ?? 'UNKNOWN'
    if (!methodMap[m]) methodMap[m] = { count: 0, total: 0 }
    methodMap[m].count += 1
    methodMap[m].total += Number(o.total)
  }
  const byPaymentMethod = Object.entries(methodMap).map(([method, data]) => ({
    method,
    count: data.count,
    total: data.total,
  }))

  return { revenue, orderCount, itemCount, avgTicket, daily, topProducts, byMargin, byPaymentMethod }
}

export async function getOrderByNumber(number: number) {
  return prisma.barOrder.findFirst({
    where: { number, status: 'OPEN' },
    include: {
      items: { include: { product: true }, orderBy: { createdAt: 'asc' } },
    },
  })
}

export async function reopenOrder(id: string, clearItems: boolean, newCustomerName?: string) {
  const order = await getOrder(id)

  // Create a NEW row — preserves the closed order in history. Keeps the old
  // number when it's free; otherwise the system picks the next free one.
  const newOrder = await withOrderNumber(async (tx, nextNumber) =>
    tx.barOrder.create({
      data: {
        number: await nextNumber(order.number),
        customerName: newCustomerName ?? order.customerName,
        notes: clearItems ? null : order.notes,
      },
      include: { items: { include: { product: true } } },
    }),
  )

  if (!clearItems && order.items.length > 0) {
    const totalAmount = order.items.reduce((sum, item) => sum.plus(item.subtotal), new Prisma.Decimal(0))
    await prisma.$transaction([
      ...order.items.map((item) =>
        prisma.barOrderItem.create({
          data: {
            orderId: newOrder.id,
            productId: item.productId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            subtotal: item.subtotal,
          },
        })
      ),
      prisma.barOrder.update({ where: { id: newOrder.id }, data: { total: totalAmount } }),
    ])
  }

  return getOrder(newOrder.id)
}

// Exclui a comanda por completo, em qualquer status (aberta, paga ou cancelada):
// itens e pagamentos (BarTransaction) saem junto — o valor deixa de contar no
// financeiro. O estoque dos itens volta só se a comanda NÃO foi paga (paga = o
// produto foi consumido; aberta/cancelada = nunca saiu de fato).
export async function deleteOrder(id: string) {
  const order = await getOrder(id)
  const restoreStock = order.status !== 'CLOSED'

  await prisma.$transaction([
    ...(restoreStock
      ? order.items
          .filter((item) => item.product.stockQuantity != null)
          .map((item) =>
            prisma.barProduct.update({
              where: { id: item.productId },
              data: { stockQuantity: { increment: item.quantity } },
            }),
          )
      : []),
    prisma.barTransaction.deleteMany({ where: { orderId: id } }),
    prisma.barOrderItem.deleteMany({ where: { orderId: id } }),
    prisma.barOrder.delete({ where: { id } }),
  ])
}

export async function removeItem(orderId: string, itemId: string) {
  const order = await getOrder(orderId)
  if (order.status === 'CLOSED' || order.status === 'CANCELLED') {
    throw Object.assign(new Error('Comanda encerrada não pode ser editada'), { statusCode: 409 })
  }

  const item = await prisma.barOrderItem.findFirst({ where: { id: itemId, orderId } })
  if (!item) throw Object.assign(new Error('Item não encontrado'), { statusCode: 404 })
  // Com recebimento parcial, o total não pode cair abaixo do que já foi pago.
  if (toCents(Number(order.total) - Number(item.subtotal)) < toCents(Number(order.paidAmount))) {
    throw Object.assign(new Error('Não dá para remover: o valor da comanda ficaria menor do que o que já foi recebido'), { statusCode: 409 })
  }

  const product = await prisma.barProduct.findUnique({ where: { id: item.productId } })

  await prisma.$transaction([
    prisma.barOrderItem.delete({ where: { id: itemId } }),
    prisma.barOrder.update({
      where: { id: orderId },
      data: { total: { decrement: item.subtotal } },
    }),
    ...(product?.stockQuantity != null
      ? [prisma.barProduct.update({
          where: { id: item.productId },
          data: { stockQuantity: { increment: item.quantity } },
        })]
      : []),
  ])

  return getOrder(orderId)
}

// ─── Recebimentos (pagamento parcial) ────────────────────────────────────────
// O cliente pode pagar só uma parte: o valor entra no Financeiro na hora (cada
// BarTransaction conta como receita) e a comanda CONTINUA ABERTA com o saldo.
// Ela só fecha quando o total estiver 100% pago.

function assertOpen(order: { status: string }) {
  if (order.status !== 'OPEN') {
    throw Object.assign(new Error('Só dá para alterar recebimentos de uma comanda aberta'), { statusCode: 409 })
  }
}

export async function addPayment(orderId: string, amount: number, paymentMethod: string) {
  const order = await getOrder(orderId)
  assertOpen(order)
  const totalCents = toCents(Number(order.total))
  const paidCents = toCents(Number(order.paidAmount))
  const remaining = remainingCents(totalCents, paidCents)
  const amountCents = toCents(amount)
  if (remaining === 0) {
    throw Object.assign(new Error('Esta comanda não tem saldo a receber'), { statusCode: 409 })
  }
  if (amountCents > remaining) {
    throw Object.assign(new Error(`O valor passa do saldo em aberto (${formatBRL(fromCents(remaining))})`), { statusCode: 400 })
  }
  const newPaidCents = paidCents + amountCents
  const fullyPaid = newPaidCents >= totalCents
  const tenantId = (order as { tenantId?: string | null }).tenantId ?? null

  await prisma.$transaction([
    prisma.barTransaction.create({
      data: { orderId, amount: fromCents(amountCents), paymentMethod, ...(tenantId ? { tenantId } : {}) },
    }),
    prisma.barOrder.update({
      where: { id: orderId },
      data: fullyPaid
        ? {
            paidAmount: fromCents(newPaidCents),
            status: 'CLOSED',
            paymentMethod: closingPaymentMethod([...order.transactions.map((t) => t.paymentMethod), paymentMethod]),
          }
        : { paidAmount: fromCents(newPaidCents) },
    }),
  ])
  return getOrder(orderId)
}

// Desfaz um recebimento lançado por engano (só com a comanda aberta).
export async function removePayment(orderId: string, transactionId: string) {
  const order = await getOrder(orderId)
  assertOpen(order)
  const tx = order.transactions.find((t) => t.id === transactionId)
  if (!tx) throw Object.assign(new Error('Recebimento não encontrado'), { statusCode: 404 })
  const newPaidCents = Math.max(0, toCents(Number(order.paidAmount)) - toCents(Number(tx.amount)))
  await prisma.$transaction([
    prisma.barTransaction.delete({ where: { id: transactionId } }),
    prisma.barOrder.update({ where: { id: orderId }, data: { paidAmount: fromCents(newPaidCents) } }),
  ])
  return getOrder(orderId)
}

// Acréscimo (positivo) ou desconto (negativo) em R$ no valor final.
export async function setAdjustment(orderId: string, adjustment: number) {
  const order = await getOrder(orderId)
  assertOpen(order)
  const result = applyAdjustment(
    toCents(Number(order.total)),
    toCents(Number(order.adjustment)),
    toCents(adjustment),
    toCents(Number(order.paidAmount)),
  )
  if ('error' in result) throw Object.assign(new Error(result.error), { statusCode: 400 })
  await prisma.barOrder.update({
    where: { id: orderId },
    data: { adjustment: fromCents(toCents(adjustment)), total: fromCents(result.totalCents) },
  })
  return getOrder(orderId)
}

// ─── Relatório de comandas ───────────────────────────────────────────────────

export async function getOrdersReport(filters: OrdersReportFilters) {
  // Dia de negócio em -03:00 (mesma convenção de getBarStats).
  const createdAt = {
    ...(filters.startDate ? { gte: new Date(filters.startDate + 'T00:00:00-03:00') } : {}),
    ...(filters.endDate ? { lte: new Date(filters.endDate + 'T23:59:59-03:00') } : {}),
  }
  const statusWhere =
    filters.status === 'PARTIAL'
      ? { status: 'OPEN', paidAmount: { gt: 0 } }
      : filters.status
        ? { status: filters.status }
        : {}

  const orders = await prisma.barOrder.findMany({
    where: {
      ...(filters.startDate || filters.endDate ? { createdAt } : {}),
      ...statusWhere,
      ...(filters.customer ? { customerName: { contains: filters.customer, mode: 'insensitive' as const } } : {}),
      ...(filters.paymentMethod
        ? {
            OR: [
              { transactions: { some: { paymentMethod: filters.paymentMethod } } },
              { paymentMethod: filters.paymentMethod },
            ],
          }
        : {}),
    },
    include: {
      transactions: { orderBy: { createdAt: 'asc' } },
      _count: { select: { items: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 1000,
  })

  const rows = orders
    .map((o) => {
      const totalCents = toCents(Number(o.total))
      const paidCents = toCents(Number(o.paidAmount))
      // Cancelada não tem saldo a receber.
      const balanceCents = o.status === 'CANCELLED' ? 0 : remainingCents(totalCents, paidCents)
      return {
        id: o.id,
        number: o.number,
        customerName: o.customerName,
        status: o.status === 'OPEN' && paidCents > 0 ? 'PARTIAL' : o.status,
        itemCount: o._count.items,
        total: fromCents(totalCents),
        adjustment: Number(o.adjustment),
        paidAmount: fromCents(paidCents),
        balance: fromCents(balanceCents),
        paymentMethod: o.paymentMethod,
        createdAt: o.createdAt,
        payments: o.transactions.map((t) => ({ id: t.id, amount: Number(t.amount), paymentMethod: t.paymentMethod, createdAt: t.createdAt })),
      }
    })
    .filter((r) => !filters.onlyWithBalance || r.balance > 0)

  const sum = (f: (r: (typeof rows)[number]) => number) => fromCents(rows.reduce((acc, r) => acc + toCents(f(r)), 0))
  const notCancelled = rows.filter((r) => r.status !== 'CANCELLED')
  return {
    summary: {
      count: rows.length,
      total: fromCents(notCancelled.reduce((acc, r) => acc + toCents(r.total), 0)),
      received: sum((r) => r.paidAmount),
      openBalance: sum((r) => r.balance),
      adjustments: sum((r) => r.adjustment),
    },
    orders: rows,
  }
}

// Comanda de serviço (não é produto do bar) — ex.: a vaga de um participante
// do rotativo, aberta no dia do horário. O valor entra como serviceAmount e
// já compõe o total; o cliente pode consumir no bar na mesma comanda.
export async function createServiceOrder(input: {
  customerName: string
  clientId?: string | null
  serviceAmount: number
  serviceLabel: string
  notes?: string | null
}) {
  return withOrderNumber(async (tx, nextNumber) =>
    tx.barOrder.create({
      data: {
        number: await nextNumber(),
        customerName: input.customerName,
        clientId: input.clientId ?? null,
        serviceAmount: input.serviceAmount,
        serviceLabel: input.serviceLabel,
        total: input.serviceAmount,
        notes: input.notes ?? null,
      },
      include: { items: { include: { product: true } } },
    }),
  )
}

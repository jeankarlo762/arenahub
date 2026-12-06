import { prisma } from '../shared/config/database'
import type { CreateFixedExpenseInput, UpdateFixedExpenseInput } from '../schemas/fixed-expense.schema'

// Despesas fixas da arena (Financeiro > Despesas fixas). O isolamento por arena/unidade é automático (middleware do
// Prisma em config/database.ts); aqui só ficam as regras do cadastro.

type Row = Awaited<ReturnType<typeof prisma.fixedExpense.findFirstOrThrow>>

function serialize(e: Row) {
  return { ...e, amount: Number(e.amount) }
}

function notFound() {
  return Object.assign(new Error('Despesa não encontrada'), { statusCode: 404 })
}

export async function listFixedExpenses(filter: { active?: boolean } = {}) {
  const rows = await prisma.fixedExpense.findMany({
    where: filter.active === undefined ? {} : { active: filter.active },
    orderBy: [{ dueDay: 'asc' }, { name: 'asc' }],
  })
  return rows.map(serialize)
}

export async function createFixedExpense(input: CreateFixedExpenseInput) {
  const row = await prisma.fixedExpense.create({
    data: {
      name: input.name,
      category: input.category,
      amount: input.amount,
      dueDay: input.dueDay,
      active: input.active,
      notes: input.notes ?? null,
    },
  })
  return serialize(row)
}

export async function updateFixedExpense(id: string, input: UpdateFixedExpenseInput) {
  if (!(await prisma.fixedExpense.findFirst({ where: { id }, select: { id: true } }))) throw notFound()
  const row = await prisma.fixedExpense.update({ where: { id }, data: input })
  return serialize(row)
}

export async function deleteFixedExpense(id: string) {
  if (!(await prisma.fixedExpense.findFirst({ where: { id }, select: { id: true } }))) throw notFound()
  await prisma.fixedExpense.delete({ where: { id } })
}

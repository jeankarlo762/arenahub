import { prisma } from '../shared/config/database'
import type { ManualEntryInput, ManualEntryFilters } from '../schemas/manual-entry.schema'

// Lançamentos manuais do Financeiro: receitas adicionais e despesas avulsas,
// sem categoria e sempre de algo que já aconteceu. O isolamento por arena e
// unidade é automático (middleware do Prisma).

type Row = Awaited<ReturnType<typeof prisma.manualEntry.findFirstOrThrow>>

export function todayInBrazil(now = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
}

// Lançamento é sempre de algo já ocorrido: data até hoje (horário de Brasília).
export function assertNotFuture(date: string, today = todayInBrazil()) {
  if (date > today) {
    throw Object.assign(new Error('O lançamento deve ser de hoje ou de uma data passada'), { statusCode: 400 })
  }
}

function serialize(e: Row) {
  return { ...e, amount: Number(e.amount), date: e.date.toISOString().slice(0, 10) }
}

// Filtro para a coluna DATE (sem horário).
export function manualDateFilter(startDate?: string, endDate?: string) {
  if (!startDate && !endDate) return undefined
  return {
    ...(startDate ? { gte: new Date(`${startDate}T00:00:00Z`) } : {}),
    ...(endDate ? { lte: new Date(`${endDate}T00:00:00Z`) } : {}),
  }
}

export async function listManualEntries(filters: ManualEntryFilters = {}) {
  const date = manualDateFilter(filters.startDate, filters.endDate)
  const rows = await prisma.manualEntry.findMany({
    where: { ...(date ? { date } : {}), ...(filters.type ? { type: filters.type } : {}) },
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
  })
  const items = rows.map(serialize)
  const income = items.filter((i) => i.type === 'INCOME').reduce((s, i) => s + i.amount, 0)
  const expense = items.filter((i) => i.type === 'EXPENSE').reduce((s, i) => s + i.amount, 0)
  const round = (v: number) => Math.round(v * 100) / 100
  return { items, totals: { income: round(income), expense: round(expense), balance: round(income - expense) } }
}

function data(input: ManualEntryInput) {
  assertNotFuture(input.date)
  return {
    type: input.type,
    description: input.description,
    amount: input.amount,
    date: new Date(`${input.date}T00:00:00Z`),
    method: input.method ?? null,
  }
}

export async function createManualEntry(input: ManualEntryInput) {
  return serialize(await prisma.manualEntry.create({ data: data(input) }))
}

export async function updateManualEntry(id: string, input: ManualEntryInput) {
  return serialize(await prisma.manualEntry.update({ where: { id }, data: data(input) }))
}

export async function deleteManualEntry(id: string) {
  await prisma.manualEntry.delete({ where: { id } })
}

// Receitas manuais no período (entram no Financeiro em "Tudo").
export async function loadManualIncome(startDate?: string, endDate?: string) {
  const date = manualDateFilter(startDate, endDate)
  const rows = await prisma.manualEntry.findMany({
    where: { type: 'INCOME', ...(date ? { date } : {}) },
    orderBy: { date: 'desc' },
  })
  return rows.map(serialize)
}

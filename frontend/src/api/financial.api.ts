import api from './axios'
import type { FinancialSummary, DailyRevenue, RevenueItem, FixedExpense, FixedExpenseInput } from '../types/financial'

type Source = 'courts' | 'bar' | 'rentals' | 'all'

interface DateRange {
  startDate?: string
  endDate?: string
  source?: Source
}

export async function getSummary(params?: DateRange): Promise<FinancialSummary> {
  const res = await api.get<FinancialSummary>('/financial/summary', { params })
  return res.data
}

export async function getDailyRevenue(params?: DateRange & { days?: number }): Promise<DailyRevenue[]> {
  const res = await api.get<DailyRevenue[]>('/financial/daily', { params })
  return res.data
}

export async function getRevenueByCourt(params?: DateRange): Promise<RevenueItem[]> {
  const res = await api.get<RevenueItem[]>('/financial/by-court', { params })
  return res.data
}

export async function getRevenueByMethod(params?: DateRange): Promise<RevenueItem[]> {
  const res = await api.get<RevenueItem[]>('/financial/by-method', { params })
  return res.data
}

export interface FinancialTransaction {
  id: string
  date: string
  type: 'court' | 'bar' | 'rental' | 'other'
  customerName: string
  description: string
  amount: number
  method: string
  status?: string
}

export async function getTransactions(params?: DateRange): Promise<FinancialTransaction[]> {
  const res = await api.get<FinancialTransaction[]>('/financial/transactions', { params })
  return res.data
}

export async function listFixedExpenses(): Promise<FixedExpense[]> {
  const res = await api.get<FixedExpense[]>('/financial/expenses')
  return res.data
}

export async function createFixedExpense(data: FixedExpenseInput): Promise<FixedExpense> {
  const res = await api.post<FixedExpense>('/financial/expenses', data)
  return res.data
}

export async function updateFixedExpense(id: string, data: Partial<FixedExpenseInput>): Promise<FixedExpense> {
  const res = await api.patch<FixedExpense>(`/financial/expenses/${id}`, data)
  return res.data
}

export async function deleteFixedExpense(id: string): Promise<void> {
  await api.delete(`/financial/expenses/${id}`)
}

// ── Lançamentos manuais (receitas adicionais e despesas avulsas) ──

export type ManualEntryType = 'INCOME' | 'EXPENSE'

export interface ManualEntry {
  id: string
  type: ManualEntryType
  description: string
  amount: number
  date: string
  method: string | null
}

export interface ManualEntryInput {
  type: ManualEntryType
  description: string
  amount: number
  date: string
  method: string | null
}

export interface ManualEntriesResult {
  items: ManualEntry[]
  totals: { income: number; expense: number; balance: number }
}

export async function listManualEntries(params: { startDate?: string; endDate?: string; type?: ManualEntryType }): Promise<ManualEntriesResult> {
  const res = await api.get<ManualEntriesResult>('/financial/entries', { params })
  return res.data
}

export async function createManualEntry(data: ManualEntryInput): Promise<ManualEntry> {
  const res = await api.post<ManualEntry>('/financial/entries', data)
  return res.data
}

export async function updateManualEntry(id: string, data: ManualEntryInput): Promise<ManualEntry> {
  const res = await api.put<ManualEntry>(`/financial/entries/${id}`, data)
  return res.data
}

export async function deleteManualEntry(id: string): Promise<void> {
  await api.delete(`/financial/entries/${id}`)
}

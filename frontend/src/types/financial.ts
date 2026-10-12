export interface FinancialSummary {
  total: number
  received: number
  pending: number
  bookingCount: number
  paymentCount: number
}

export interface DailyRevenue {
  date: string
  revenue: number
}

export interface RevenueItem {
  id?: string
  name?: string
  method?: string
  revenue: number
  count: number
}

export type FixedExpenseCategory =
  | 'RENT' | 'UTILITIES' | 'PAYROLL' | 'INTERNET' | 'ACCOUNTING' | 'MAINTENANCE' | 'TAXES' | 'MARKETING' | 'OTHER'

export interface FixedExpense {
  id: string
  name: string
  category: FixedExpenseCategory
  amount: number
  dueDay: number
  active: boolean
  notes: string | null
  createdAt: string
  updatedAt: string
}

export type FixedExpenseInput = Omit<FixedExpense, 'id' | 'createdAt' | 'updatedAt'>

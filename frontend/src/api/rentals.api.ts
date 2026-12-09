import api from './axios'
import type { Rental, RentalSlot, RentalPayment } from '../types/rental'

interface RentalRaw {
  id: string
  courtId: string
  court: { id: string; name: string }
  clientId?: string
  client?: { id: string; firstName: string; lastName: string }
  clientName: string
  clientPhone?: string | null
  weekdays: string
  slots: string
  startDate: string
  endDate?: string
  plan?: string | null
  paymentMethod?: string | null
  paymentDay?: number | null
  paymentFrequency?: string | null
  notes?: string
  active: boolean
  allowAnyTime?: boolean
  createdAt: string
  updatedAt: string
}

function parseRental(r: RentalRaw): Rental {
  let weekdays: number[] = []
  let slots: RentalSlot[] = []
  try { weekdays = JSON.parse(r.weekdays) } catch { weekdays = [] }
  try { slots = JSON.parse(r.slots) } catch { slots = [] }
  return {
    ...r,
    weekdays,
    slots,
    plan: (r.plan as Rental['plan']) ?? null,
    paymentMethod: (r.paymentMethod as Rental['paymentMethod']) ?? null,
    paymentDay: r.paymentDay ?? null,
    paymentFrequency: (r.paymentFrequency as Rental['paymentFrequency']) ?? null,
    clientPhone: r.clientPhone ?? null,
  }
}

export async function listRentals(params?: {
  courtId?: string
  clientId?: string
  active?: boolean
  date?: string
}): Promise<Rental[]> {
  const res = await api.get<RentalRaw[]>('/rentals', { params })
  return res.data.map(parseRental)
}

export async function getRental(id: string): Promise<Rental> {
  const res = await api.get<RentalRaw>(`/rentals/${id}`)
  return parseRental(res.data)
}

export async function createRental(data: {
  courtId?: string
  clientId?: string
  clientName: string
  clientPhone?: string
  weekdays: number[]
  slots: RentalSlot[]
  startDate: string
  endDate?: string
  plan?: string
  paymentMethod?: string
  paymentDay?: number | null
  paymentFrequency?: string
  monthlyPrice?: number | null
  notes?: string
  allowAnyTime?: boolean
}): Promise<Rental> {
  const res = await api.post<RentalRaw>('/rentals', data)
  return parseRental(res.data)
}

export async function updateRental(id: string, data: Partial<{
  courtId: string
  clientId: string
  clientName: string
  clientPhone: string
  weekdays: number[]
  slots: RentalSlot[]
  startDate: string
  endDate: string
  plan: string
  paymentMethod: string
  paymentDay: number | null
  paymentFrequency: string
  monthlyPrice: number | null
  notes: string
  allowAnyTime: boolean
  active: boolean
}>): Promise<Rental> {
  const res = await api.put<RentalRaw>(`/rentals/${id}`, data)
  return parseRental(res.data)
}

export async function deleteRental(id: string): Promise<void> {
  await api.delete(`/rentals/${id}`)
}

export async function listRentalPayments(rentalId: string): Promise<RentalPayment[]> {
  const res = await api.get<RentalPayment[]>(`/rentals/${rentalId}/payments`)
  return res.data
}

export async function toggleRentalPayment(rentalId: string, paymentId: string, paid: boolean): Promise<RentalPayment> {
  const res = await api.patch<RentalPayment>(`/rentals/${rentalId}/payments/${paymentId}`, { paid })
  return res.data
}

export interface RentalReport {
  activeCount: number
  inactiveCount: number
  totalCount: number
  estimatedRevenue: number
  topCourts: { courtName: string; rentalCount: number; estimatedRevenue: number }[]
  weekdayActivity: { weekday: number; rentalCount: number }[]
  paidInPeriod: number
  pendingInPeriod: number
  overdueTotal: number
  rentals: RentalReportRow[]
}

export interface RentalReportRow {
  id: string
  clientName: string
  clientPhone: string | null
  court: string | null
  weekdays: number[]
  slots: RentalSlot[]
  plan: string | null
  paymentFrequency: string | null
  monthlyPrice: number | null
  active: boolean
  startDate: string
  endDate: string | null
  paidInPeriod: number
  pendingInPeriod: number
  overdue: number
  overdueCount: number
  nextDue: { date: string; amount: number } | null
}

export async function getRentalReport(params?: { startDate?: string; endDate?: string }): Promise<RentalReport> {
  const res = await api.get<RentalReport>('/rentals/report', { params })
  return res.data
}

export interface OverduePayment {
  id: string
  rentalId: string
  dueDate: string
  amount: number
  status: string
  rental: { id: string; clientName: string; active: boolean }
}

export async function getOverduePayments(): Promise<OverduePayment[]> {
  const res = await api.get<OverduePayment[]>('/rentals/overdue')
  return res.data
}

export interface RentalSlotOption {
  startTime: string
  endTime: string
  free: boolean
}

export interface RentalSlotOptionsDay {
  weekday: number
  open: boolean
  slots: RentalSlotOption[]
}

/** Grade da quadra (duração/passo configurados) por dia da semana, com o que já está ocupado. */
export async function getSlotOptions(
  courtId: string,
  excludeRentalId?: string,
): Promise<{ slotMinutes: number; days: RentalSlotOptionsDay[] }> {
  const res = await api.get('/rentals/slot-options', { params: { courtId, excludeRentalId } })
  return res.data
}

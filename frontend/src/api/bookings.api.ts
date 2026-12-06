import api from './axios'
import type { Booking, BookingSplitPerson, CreateBookingPayload, PaymentMethod, PaymentStatus, RotatingJoinPayload } from '../types/booking'

export async function listBookings(params?: {
  date?: string
  startDate?: string
  endDate?: string
  courtId?: string
  status?: string
  createdDate?: string
  customerName?: string
  source?: 'MANUAL' | 'PUBLIC' | 'RENTAL'
  couponCode?: string
  hasCoupon?: 'true' | 'false'
  search?: string
  sort?: 'recent' | 'asc' | 'desc'
}): Promise<Booking[]> {
  const res = await api.get<Booking[]>('/bookings', { params })
  return res.data
}

export async function getBooking(id: string): Promise<Booking> {
  const res = await api.get<Booking>(`/bookings/${id}`)
  return res.data
}

export async function getNotifications(): Promise<Booking[]> {
  const res = await api.get<Booking[]>('/bookings/notifications')
  return res.data
}

export interface BookingRankingEntry { name: string; count: number; total: number }

export interface BookingStats {
  period: { startDate: string; endDate: string }
  totalFiltered: number
  totalValue: number
  avgPerDay: number
  avgPerWeek: number
  avgLast30Days: number
  topClientLast30Days: BookingRankingEntry | null
  ranking: BookingRankingEntry[]
  searchResult: { count: number; total: number } | null
}

export async function getBookingStats(params: {
  startDate?: string
  endDate?: string
  minValue?: number
  maxValue?: number
  search?: string
  source?: 'MANUAL' | 'PUBLIC' | 'RENTAL'
}): Promise<BookingStats> {
  const res = await api.get<BookingStats>('/bookings/stats', { params })
  return res.data
}

export async function createBooking(data: CreateBookingPayload): Promise<Booking> {
  const res = await api.post<Booking>('/bookings', data)
  return res.data
}

export async function updateBookingStatus(id: string, status: string): Promise<Booking> {
  const res = await api.patch<Booking>(`/bookings/${id}/status`, { status })
  return res.data
}

// Move o agendamento para outra quadra (mesma data e horário) — só administradores.
export async function transferBooking(id: string, courtId: string): Promise<Booking> {
  const res = await api.patch<Booking>(`/bookings/${id}/transfer`, { courtId })
  return res.data
}

export async function createPayment(
  bookingId: string,
  data: { amount: number; method: PaymentMethod; paidAt?: string; notes?: string },
) {
  const res = await api.post(`/bookings/${bookingId}/payment`, data)
  return res.data
}

export async function updatePayment(
  bookingId: string,
  data: { status: PaymentStatus; paidAt?: string; notes?: string },
) {
  const res = await api.patch(`/bookings/${bookingId}/payment`, data)
  return res.data
}

// Exclusão definitiva — restrita a administradores no backend.
export async function deleteBooking(id: string): Promise<void> {
  await api.delete(`/bookings/${id}`)
}

// Rotativo: inscreve participantes (cria a sessão se for o primeiro).
export async function joinRotating(data: RotatingJoinPayload): Promise<Booking> {
  const res = await api.post<Booking>('/bookings/rotating', data)
  return res.data
}

export async function removeParticipant(bookingId: string, participantId: string): Promise<Booking> {
  const res = await api.delete<Booking>(`/bookings/${bookingId}/participants/${participantId}`)
  return res.data
}

// Divide o valor da quadra entre pessoas (cada uma ganha a própria comanda no dia).
export async function setBookingSplit(bookingId: string, people: BookingSplitPerson[]): Promise<Booking> {
  const res = await api.put<Booking>(`/bookings/${bookingId}/split`, { people })
  return res.data
}

export async function clearBookingSplit(bookingId: string): Promise<Booking> {
  const res = await api.delete<Booking>(`/bookings/${bookingId}/split`)
  return res.data
}

// Abre a comanda do agendamento agora: o valor da quadra entra na comanda aberta
// do cliente (junto do consumo do bar) ou numa comanda nova.
export async function openBookingOrder(bookingId: string): Promise<Booking> {
  const res = await api.post<Booking>(`/bookings/${bookingId}/order`)
  return res.data
}

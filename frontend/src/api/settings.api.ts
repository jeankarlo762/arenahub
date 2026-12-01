import api from './axios'
import type { FeatureFlags } from '../config/featureFlags'

export interface PaymentFee {
  method: string
  feePercent: number
}

// RESET SYSTEM: apaga todas as informações da arena. `confirm` precisa ser "RESETAR".
export async function resetSystem(): Promise<void> {
  await api.post('/settings/reset-system', { confirm: 'RESETAR' })
}

export async function getPaymentFees(): Promise<PaymentFee[]> {
  const res = await api.get<PaymentFee[]>('/settings/payment-fees')
  return res.data
}

export async function upsertPaymentFee(method: string, feePercent: number): Promise<PaymentFee> {
  const res = await api.put<PaymentFee>(`/settings/payment-fees/${method}`, { feePercent })
  return res.data
}

export interface DayHours {
  dayOfWeek: number
  openTime: string
  closeTime: string
  active: boolean
  bufferMinutes: number
}

export async function getBusinessHours(): Promise<DayHours[]> {
  const res = await api.get<DayHours[]>('/settings/business-hours')
  return res.data
}

export async function saveBusinessHours(hours: DayHours[]): Promise<DayHours[]> {
  const res = await api.put<DayHours[]>('/settings/business-hours', { hours })
  return res.data
}

// Faixas de horário da arena: períodos livres (13:00–15:00, 13:00–14:00, ...)
// que podem ser marcados como horário nobre, ter valor próprio e promoção.
export interface TimePeriod {
  id: string
  courtId: string | null
  label: string | null
  weekdays: number[]
  startTime: string
  endTime: string
  premium: boolean
  price: number | null
  promoPrice: number | null
  promoLabel: string | null
  active: boolean
}

export type TimePeriodPayload = Omit<TimePeriod, 'id'>

export async function listTimePeriods(): Promise<TimePeriod[]> {
  const res = await api.get<TimePeriod[]>('/settings/time-periods')
  return res.data
}

export async function createTimePeriod(data: TimePeriodPayload): Promise<TimePeriod> {
  const res = await api.post<TimePeriod>('/settings/time-periods', data)
  return res.data
}

export async function updateTimePeriod(id: string, data: TimePeriodPayload): Promise<TimePeriod> {
  const res = await api.put<TimePeriod>(`/settings/time-periods/${id}`, data)
  return res.data
}

export async function deleteTimePeriod(id: string): Promise<void> {
  await api.delete(`/settings/time-periods/${id}`)
}

export async function setTimePeriodActive(id: string, active: boolean): Promise<TimePeriod> {
  const res = await api.patch<TimePeriod>(`/settings/time-periods/${id}/active`, { active })
  return res.data
}

// Turnos: criados/editados/excluídos livremente pelo tenant, cada um com
// faixa de horário e preço/promoção próprios.
export interface Shift {
  key: string
  name: string
  startTime: string
  endTime: string
  active: boolean
  premium: boolean
  price: number | null
  promoPrice: number | null
  promoLabel: string | null
  bufferMinutes: number
  sortOrder: number
}

export type ShiftInput = Omit<Shift, 'key' | 'sortOrder'>

export async function getShifts(): Promise<Shift[]> {
  const res = await api.get<Shift[]>('/settings/shifts')
  return res.data
}

export async function createShift(input: ShiftInput): Promise<Shift> {
  const res = await api.post<Shift>('/settings/shifts', input)
  return res.data
}

export async function updateShift(key: string, input: ShiftInput): Promise<Shift> {
  const res = await api.put<Shift>(`/settings/shifts/${encodeURIComponent(key)}`, input)
  return res.data
}

export async function deleteShift(key: string): Promise<void> {
  await api.delete(`/settings/shifts/${encodeURIComponent(key)}`)
}

// Configurações Gerais: liga/desliga funções específicas por módulo
export async function getFeatureFlags(): Promise<FeatureFlags> {
  const res = await api.get<FeatureFlags>('/settings/feature-flags')
  return res.data
}

export async function setFeatureFlags(flags: Partial<FeatureFlags>): Promise<FeatureFlags> {
  const res = await api.put<FeatureFlags>('/settings/feature-flags', flags)
  return res.data
}

// Faixas de horário por quadra (Configurações → Horários)
export interface CourtBand {
  id: string | null
  name: string
  startTime: string
  endTime: string
  active: boolean
  premium: boolean
  price: number | null
  promoPrice: number | null
  promoLabel: string | null
  intervalMinutes: number | null
  cleanupMinutes: number
  /** Faixa rotativa: a faixa inteira é uma sessão; price = valor por pessoa. */
  rotating: boolean
  /** Limite de participantes do rotativo (null = sem limite). */
  capacity: number | null
  sortOrder: number
}

export type CourtBandInput = Omit<CourtBand, 'id' | 'sortOrder' | 'price'> & { price: number }

export interface CourtBandsView {
  courtId: string
  // false = sugestão ainda não salva; a quadra segue usando os Turnos da arena.
  configured: boolean
  bands: CourtBand[]
}

export async function getCourtBands(courtId: string): Promise<CourtBandsView> {
  const res = await api.get<CourtBandsView>(`/settings/courts/${encodeURIComponent(courtId)}/bands`)
  return res.data
}

export async function setCourtBands(courtId: string, bands: CourtBandInput[]): Promise<CourtBandsView> {
  const res = await api.put<CourtBandsView>(`/settings/courts/${encodeURIComponent(courtId)}/bands`, { bands })
  return res.data
}

export async function copyCourtBandsToAll(courtId: string): Promise<{ courts: number }> {
  const res = await api.post<{ courts: number }>(`/settings/courts/${encodeURIComponent(courtId)}/bands/copy-to-all`)
  return res.data
}

// Mesmas faixas para todas as quadras (opção "Definir faixas individualmente
// por quadra" desligada): uma duração e um conjunto de faixas para todas.
export interface SharedBandsView {
  slotMinutes: number
  configured: boolean
  bands: CourtBand[]
}

export async function getSharedBands(): Promise<SharedBandsView> {
  const res = await api.get<SharedBandsView>('/settings/bands')
  return res.data
}

export async function setSharedBands(slotMinutes: number, bands: CourtBandInput[]): Promise<SharedBandsView> {
  const res = await api.put<SharedBandsView>('/settings/bands', { slotMinutes, bands })
  return res.data
}

export interface PixInfo {
  key: string | null
  recipientName: string | null
  city: string | null
  /** Valor fixo embutido no código, se houver. */
  amount: string | null
}

export interface PixConfig {
  pixCopyPaste: string | null
  info: PixInfo | null
  /** Sinal cobrado, em % do valor do agendamento. */
  depositPercent: number
}

export async function getPixConfig(): Promise<PixConfig> {
  const res = await api.get<PixConfig>('/settings/pix')
  return res.data
}

// pixCopyPaste vazio remove o Pix da arena.
export async function savePixConfig(data: { pixCopyPaste?: string; depositPercent?: number }): Promise<PixConfig> {
  const res = await api.put<PixConfig>('/settings/pix', data)
  return res.data
}

export interface PixCharge {
  amountCents: number
  totalCents: number
  depositPercent: number
  /** Pix copia e cola já com o valor do sinal embutido. */
  code: string
}

export async function getPixCharge(totalCents: number): Promise<PixCharge> {
  const res = await api.post<PixCharge>('/settings/pix/charge', { totalCents })
  return res.data
}

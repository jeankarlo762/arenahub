import api from './axios'
import type { Court, CourtAvailability, CourtOccupancy, CourtPhoto } from '../types/court'

export async function listCourts(params?: { active?: boolean; type?: string }): Promise<Court[]> {
  const res = await api.get<Court[]>('/courts', { params })
  return res.data
}

export async function getCourt(id: string): Promise<Court> {
  const res = await api.get<Court>(`/courts/${id}`)
  return res.data
}

export async function createCourt(data: Partial<Court>): Promise<Court> {
  const res = await api.post<Court>('/courts', data)
  return res.data
}

export async function updateCourt(id: string, data: Partial<Court>): Promise<Court> {
  const res = await api.put<Court>(`/courts/${id}`, data)
  return res.data
}

export async function deactivateCourt(id: string): Promise<Court> {
  const res = await api.delete<Court>(`/courts/${id}`)
  return res.data
}

export async function activateCourt(id: string): Promise<Court> {
  const res = await api.put<Court>(`/courts/${id}`, { active: true })
  return res.data
}

// Exclusão do ponto de vista do cliente — a quadra some de toda tela/lista/
// link público, mas continua no banco: agendamentos, locações e torneios já
// registrados não são afetados.
export async function deleteCourt(id: string): Promise<void> {
  await api.delete(`/courts/${id}/exclude`)
}

export async function getCourtAvailability(
  id: string,
  date: string,
): Promise<CourtAvailability> {
  const res = await api.get<CourtAvailability>(`/courts/${id}/availability`, {
    params: { date },
  })
  return res.data
}

export async function getCurrentBooking(courtId: string): Promise<{
  booking: { id: string; customerName: string; startTime: string; endTime: string } | null
  currentTime: string
}> {
  const res = await api.get(`/courts/${courtId}/current-booking`)
  return res.data
}

export async function getCourtsOccupancy(): Promise<CourtOccupancy[]> {
  const res = await api.get<CourtOccupancy[]>('/courts/occupancy')
  return res.data
}

// ---------- Fotos da quadra ----------
// A imagem em si é servida pela rota pública (o <img> não manda o token).
export function courtPhotoUrl(photoId: string): string {
  const base = import.meta.env.VITE_API_URL ?? ''
  return `${base}/api/public/court-photos/${photoId}`
}

export async function listCourtPhotos(courtId: string): Promise<CourtPhoto[]> {
  const res = await api.get<CourtPhoto[]>(`/courts/${courtId}/photos`)
  return res.data
}

export async function uploadCourtPhoto(
  courtId: string,
  photo: { data: string; mimeType: string },
): Promise<CourtPhoto> {
  const res = await api.post<CourtPhoto>(`/courts/${courtId}/photos`, photo)
  return res.data
}

export async function deleteCourtPhoto(courtId: string, photoId: string): Promise<void> {
  await api.delete(`/courts/${courtId}/photos/${photoId}`)
}

export interface CourtSlotPrice {
  id: string
  courtId: string
  startTime: string
  price: number
}

export async function listCourtSlotPrices(courtId: string): Promise<CourtSlotPrice[]> {
  const res = await api.get<CourtSlotPrice[]>(`/courts/${courtId}/slot-prices`)
  return res.data
}

export async function upsertCourtSlotPrice(courtId: string, startTime: string, price: number): Promise<CourtSlotPrice> {
  const res = await api.put<CourtSlotPrice>(`/courts/${courtId}/slot-prices`, { startTime, price })
  return res.data
}

export async function deleteCourtSlotPrice(courtId: string, startTime: string): Promise<void> {
  await api.delete(`/courts/${courtId}/slot-prices`, { data: { startTime } })
}

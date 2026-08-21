import axios from 'axios'

export const publicApi = axios.create({
  baseURL: import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api` : '/api',
})

export interface PublicBookingItem {
  courtId: string
  date: string
  startTime: string
  endTime: string
  customerName: string
  customerPhone: string
  customerEmail?: string
  totalPrice: number
}

// Per-item outcome of a batch booking submission — mirrors what the backend
// returns so the UI can keep distinguishing confirmed vs. failed slots.
export interface BatchBookingItemResult {
  ok: boolean
  startTime: string
  endTime: string
  message?: string
}

// Creates several bookings from one submission (customer picking multiple
// time slots at once). Replaces firing one POST per slot — the backend
// validates/creates each item and sends a single consolidated WhatsApp
// notification instead of one per slot.
export async function createBookingBatch(
  slug: string,
  items: PublicBookingItem[],
): Promise<BatchBookingItemResult[]> {
  const res = await publicApi.post<{ results: BatchBookingItemResult[] }>(`/public/booking/${slug}/batch`, items)
  return res.data.results
}

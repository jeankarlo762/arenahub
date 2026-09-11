export interface Schedule {
  id: string
  courtId: string
  dayOfWeek: number
  openTime: string
  closeTime: string
  active: boolean
}

/** Foto da quadra — só o id trafega; a imagem vem por `courtPhotoUrl(id)`. */
export interface CourtPhoto {
  id: string
}

export interface Court {
  id: string
  name: string
  type: string
  description?: string
  capacity?: number | null
  active: boolean
  imageUrl?: string
  pricePerSlot: number
  slotMinutes: number
  /** Passo entre os horários mostrados (ex.: 30 = a cada meia hora). null = mesmo que a duração (slotMinutes). */
  slotInterval?: number | null
  photos?: CourtPhoto[]
  schedules: Schedule[]
  _count?: { bookings: number }
  createdAt: string
  updatedAt: string
}

export interface SlotBookingInfo {
  id: string
  customerName: string
  customerPhone: string
}

export interface AvailabilitySlot {
  startTime: string
  endTime: string
  available: boolean
  /** Valor cobrado no horário (já com a promoção aplicada, quando houver). */
  price: number
  /** Valor cheio — exibido riscado quando há promoção. */
  basePrice: number
  /** Horário nobre (faixa marcada como premium na configuração da arena). */
  premium: boolean
  promo: boolean
  promoLabel?: string | null
  periodLabel?: string | null
  periodId?: string | null
  /** Turno (Manhã/Tarde/Noite) em que este horário cai, se algum estiver
   *  configurado e ativo — agrupa a grade e habilita a promoção do turno
   *  quando 2+ horários dele forem selecionados juntos. */
  shiftKey?: 'MANHA' | 'TARDE' | 'NOITE' | null
  shiftPromoPrice?: number | null
  shiftPromoLabel?: string | null
  booking?: SlotBookingInfo
  rental?: { clientName: string }
}

// Faixa de horário ativa cujo preço fechado só vale quando a seleção cobre o
// intervalo INTEIRO dela de uma vez (ver backend time-period.service.ts,
// resolveBookingPricing) — não aparece nos horários individuais.
export interface AvailabilityPackage {
  id: string
  startTime: string
  endTime: string
  label: string | null
  premium: boolean
  price: number
  available: boolean
}

export interface CourtAvailability {
  available: boolean
  reason?: string
  court?: { id: string; name: string }
  date?: string
  slotMinutes?: number
  pricePerSlot?: number
  slots: AvailabilitySlot[]
  packages?: AvailabilityPackage[]
}

export interface CurrentBooking {
  id: string
  customerName: string
  startTime: string
  endTime: string
}

export interface CourtOccupancy {
  courtId: string
  booking: CurrentBooking | null
}

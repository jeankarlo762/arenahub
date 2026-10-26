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
  /** Turnos que esta quadra atende, como JSON (ex.: '["TARDE","NOITE"]') — "[]" = todos os turnos ativos do tenant, sem restrição. */
  enabledShiftKeys: string
  /** Dias da semana em que esta quadra funciona, como JSON (ex.: '[1,2,3,4,5]', 0=Dom..6=Sáb) — "[]" = todos os dias. */
  enabledWeekdays: string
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
  /** Turno em que este horário cai, se algum estiver configurado e ativo —
   *  agrupa a grade e habilita a promoção do turno quando 2+ horários dele
   *  forem selecionados juntos. */
  shiftKey?: string | null
  shiftName?: string | null
  shiftPromoPrice?: number | null
  shiftPromoLabel?: string | null
  booking?: SlotBookingInfo
  rental?: { clientName: string }
  /** Sessão rotativa: a faixa inteira é um horário só, com valor por pessoa
   *  (`price`) e vagas. capacity null = sem limite; spotsLeft 0 = Esgotado. */
  rotating?: boolean
  capacity?: number | null
  participants?: number
  spotsLeft?: number | null
}

export interface CourtAvailability {
  available: boolean
  reason?: string
  court?: { id: string; name: string }
  date?: string
  slotMinutes?: number
  pricePerSlot?: number
  slots: AvailabilitySlot[]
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

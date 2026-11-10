export type BookingStatus = 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW'
export type BookingSource = 'MANUAL' | 'PUBLIC' | 'RENTAL'
export type PaymentMethod = 'CASH' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'PIX' | 'TRANSFER'
export type PaymentStatus = 'PENDING' | 'PAID' | 'REFUNDED'

export interface Payment {
  id: string
  bookingId: string
  amount: number
  method: PaymentMethod
  paidAt?: string
  status: PaymentStatus
  notes?: string
  createdAt: string
}

export interface Booking {
  id: string
  courtId: string
  court: { id: string; name: string; type?: string } | null
  customerName: string
  customerPhone: string
  customerEmail?: string
  date: string
  startTime: string
  endTime: string
  totalPrice: number
  status: BookingStatus
  source: BookingSource
  /** Preenchido nas ocorrências geradas a partir de um mensalista. */
  rentalId?: string | null
  /** Reserva feita em uma faixa de horário nobre. */
  premium?: boolean
  periodLabel?: string | null
  /** Cupom de desconto aplicado (link público). */
  couponCode?: string | null
  discountAmount?: number
  notes?: string
  payment?: Payment
  /** Sessão rotativa: a faixa inteira, com participantes e limite de vagas. */
  rotating?: boolean
  capacity?: number | null
  participants?: BookingParticipant[]
  /** Agendamento comum: comanda que cobra o valor da quadra (aberta no dia). */
  orderId?: string | null
  createdAt: string
  updatedAt: string
}

// Participante de uma sessão rotativa ou pessoa do rateio do valor da quadra. bookedByName = quem inscreveu (amigo).
// orderId = comanda dele, aberta no dia do horário.
export interface BookingParticipant {
  id: string
  name: string
  phone?: string | null
  bookedByName?: string | null
  price: number
  orderId?: string | null
  createdAt: string
}

export interface RotatingJoinPayload {
  courtId: string
  date: string
  startTime: string
  customerName: string
  customerPhone?: string | null
  friends: string[]
}

export interface CreateBookingPayload {
  courtId: string
  customerName: string
  customerPhone: string
  customerEmail?: string
  date: string
  startTime: string
  endTime: string
  totalPrice: number
  notes?: string
}

export interface BookingSplitPerson {
  name: string
  phone?: string | null
}

export interface RentalSlot {
  startTime: string
  endTime: string
  price: number
  // Dias da semana em que este horário vale; ausente = todos os dias do mensalista.
  weekdays?: number[]
}

export type RentalPlan = '1M' | '3M' | '6M' | '12M' | 'CUSTOM'
export type RentalPaymentMethod = 'CASH' | 'PIX' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'TRANSFER'
export type RentalPaymentFrequency = 'DAILY' | 'MONTHLY'

export interface RentalPayment {
  id: string
  rentalId: string
  dueDate: string
  amount: number
  status: 'PENDING' | 'PAID'
  paidAt?: string | null
}

export interface Rental {
  id: string
  courtId?: string
  court?: { id: string; name: string }
  clientId?: string
  client?: { id: string; firstName: string; lastName: string }
  clientName: string
  clientPhone?: string | null
  weekdays: number[]
  slots: RentalSlot[]
  startDate: string
  endDate?: string
  plan?: RentalPlan | null
  paymentMethod?: RentalPaymentMethod | null
  paymentDay?: number | null
  paymentFrequency?: RentalPaymentFrequency | null
  // Plano personalizado: valor mensal fixo (null = ocorrências × valor do horário).
  monthlyPrice?: number | string | null
  notes?: string
  active: boolean
  // Pode ocupar qualquer horário do dia, mesmo fechado ao público.
  allowAnyTime?: boolean
  createdAt: string
  updatedAt: string
}

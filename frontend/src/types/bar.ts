export type BarOrderStatus = 'OPEN' | 'CLOSED' | 'CANCELLED'

export interface BarProduct {
  id: string
  name: string
  description?: string
  price: number
  costPrice: number
  category?: string
  stockQuantity?: number | null
  active: boolean
  photo?: { id: string } | null
  createdAt: string
  updatedAt: string
}

export interface BarOrderItem {
  id: string
  orderId: string
  productId: string
  product: BarProduct
  quantity: number
  unitPrice: number
  subtotal: number
  createdAt: string
}

// Recebimento (parcial ou total) de uma comanda.
export interface BarPayment {
  id: string
  amount: number
  paymentMethod: string
  createdAt: string
}

export interface BarOrder {
  id: string
  number: number
  customerName: string
  status: BarOrderStatus
  /** Valor final = itens + adjustment. */
  total: number
  /** Acréscimo (+) ou desconto (−) em R$, já incluído em total. */
  adjustment?: number
  /** Cobrança de serviço (ex.: vaga no rotativo), já incluída em total. */
  serviceAmount?: number
  serviceLabel?: string | null
  /** Soma dos recebimentos; abaixo de total = pagamento parcial (comanda aberta). */
  paidAmount?: number
  transactions?: BarPayment[]
  notes?: string
  paymentMethod?: string
  items: BarOrderItem[]
  createdAt: string
  updatedAt: string
}

export type OrdersReportStatus = 'OPEN' | 'PARTIAL' | 'CLOSED' | 'CANCELLED'

export interface OrdersReportRow {
  id: string
  number: number
  customerName: string
  status: OrdersReportStatus
  itemCount: number
  total: number
  adjustment: number
  paidAmount: number
  balance: number
  paymentMethod: string | null
  createdAt: string
  payments: BarPayment[]
}

export interface OrdersReport {
  summary: { count: number; total: number; received: number; openBalance: number; adjustments: number }
  orders: OrdersReportRow[]
}

export interface OrdersReportFilters {
  startDate?: string
  endDate?: string
  status?: OrdersReportStatus
  customer?: string
  paymentMethod?: string
  onlyWithBalance?: boolean
}

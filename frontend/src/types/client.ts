export interface Client {
  id: string
  firstName: string
  lastName: string
  phone?: string
  createdAt: string
  updatedAt: string
  totalSpent?: number
  totalBookings?: number
  totalOrders?: number
}

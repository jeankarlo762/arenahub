import api from './axios'
import type { BarProduct, BarOrder, BarOrderStatus, OrdersReport, OrdersReportFilters } from '../types/bar'

// Categories
export interface BarCategory { id: string; name: string; createdAt: string }

export async function listCategories(): Promise<BarCategory[]> {
  const res = await api.get<BarCategory[]>('/bar/categories')
  return res.data
}

export async function createCategory(name: string): Promise<BarCategory> {
  const res = await api.post<BarCategory>('/bar/categories', { name })
  return res.data
}

export async function deleteCategory(id: string): Promise<void> {
  await api.delete(`/bar/categories/${id}`)
}

// Products
export async function listProducts(active?: boolean): Promise<BarProduct[]> {
  const res = await api.get<BarProduct[]>('/bar/products', {
    params: active !== undefined ? { active } : undefined,
  })
  return res.data
}

export async function createProduct(data: {
  name: string
  description?: string
  price: number
  costPrice?: number
  category?: string
  stockQuantity?: number | null
}): Promise<BarProduct> {
  const res = await api.post<BarProduct>('/bar/products', data)
  return res.data
}

export async function updateProduct(id: string, data: Partial<{
  name: string
  description: string
  price: number
  costPrice: number
  category: string
  stockQuantity: number | null
}>): Promise<BarProduct> {
  const res = await api.put<BarProduct>(`/bar/products/${id}`, data)
  return res.data
}

export async function deleteProduct(id: string): Promise<void> {
  await api.delete(`/bar/products/${id}`)
}

// Foto do produto — a imagem em si é servida pela rota pública (o <img> não
// manda o token), mesmo padrão da foto da quadra.
export function productPhotoUrl(photoId: string): string {
  const base = import.meta.env.VITE_API_URL ?? ''
  return `${base}/api/public/bar-product-photos/${photoId}`
}

export async function setProductPhoto(
  productId: string,
  photo: { data: string; mimeType: string },
): Promise<{ id: string; mimeType: string; createdAt: string }> {
  const res = await api.post(`/bar/products/${productId}/photo`, photo)
  return res.data
}

export async function removeProductPhoto(productId: string): Promise<void> {
  await api.delete(`/bar/products/${productId}/photo`)
}

// Orders
export async function listOrders(status?: BarOrderStatus): Promise<BarOrder[]> {
  const res = await api.get<BarOrder[]>('/bar/orders', {
    params: status ? { status } : undefined,
  })
  return res.data
}

export async function getOrder(id: string): Promise<BarOrder> {
  const res = await api.get<BarOrder>(`/bar/orders/${id}`)
  return res.data
}

export async function createOrder(data: {
  customerName: string
  customerPhone?: string
  notes?: string
}): Promise<BarOrder> {
  const res = await api.post<BarOrder>('/bar/orders', data)
  return res.data
}

export async function updateOrder(id: string, data: {
  customerName?: string
  notes?: string
}): Promise<BarOrder> {
  const res = await api.put<BarOrder>(`/bar/orders/${id}`, data)
  return res.data
}

export async function updateOrderStatus(id: string, status: BarOrderStatus, paymentMethod?: string): Promise<BarOrder> {
  const res = await api.patch<BarOrder>(`/bar/orders/${id}/status`, { status, paymentMethod })
  return res.data
}

export async function addItem(orderId: string, data: {
  productId: string
  quantity: number
}): Promise<BarOrder> {
  const res = await api.post<BarOrder>(`/bar/orders/${orderId}/items`, data)
  return res.data
}

export interface BarTopProduct {
  productId: string
  name: string
  quantity: number
  revenue: number
  costPrice: number
  salePrice: number
  margin: number
}

export interface BarPaymentMethod {
  method: string
  count: number
  total: number
}

export interface BarStats {
  revenue: number
  orderCount: number
  itemCount: number
  avgTicket: number
  daily: { date: string; revenue: number; count: number }[]
  topProducts: BarTopProduct[]
  byMargin: BarTopProduct[]
  byPaymentMethod: BarPaymentMethod[]
}

export async function getBarStats(startDate: string, endDate: string): Promise<BarStats> {
  const res = await api.get<BarStats>('/bar/stats', { params: { startDate, endDate } })
  return res.data
}

export async function getTopClients(): Promise<{ customerName: string; total: number; orderCount: number }[]> {
  const res = await api.get('/bar/top-clients')
  return res.data
}

// Exclui a comanda em qualquer status (só admin) — itens e pagamentos saem junto.
export async function deleteOrder(id: string): Promise<void> {
  await api.delete(`/bar/orders/${id}`)
}

export async function removeItem(orderId: string, itemId: string): Promise<BarOrder> {
  const res = await api.delete<BarOrder>(`/bar/orders/${orderId}/items/${itemId}`)
  return res.data
}

export async function reopenOrder(id: string, clearItems: boolean, newCustomerName?: string): Promise<BarOrder> {
  const res = await api.patch<BarOrder>(`/bar/orders/${id}/reopen`, { clearItems, newCustomerName })
  return res.data
}

// Recebimento parcial ou total — a comanda só fecha quando o saldo zera.
export async function addPayment(orderId: string, amount: number, paymentMethod: string): Promise<BarOrder> {
  const res = await api.post<BarOrder>(`/bar/orders/${orderId}/payments`, { amount, paymentMethod })
  return res.data
}

export async function removePayment(orderId: string, transactionId: string): Promise<BarOrder> {
  const res = await api.delete<BarOrder>(`/bar/orders/${orderId}/payments/${transactionId}`)
  return res.data
}

// Acréscimo (positivo) ou desconto (negativo) em R$ no valor final.
export async function setAdjustment(orderId: string, adjustment: number): Promise<BarOrder> {
  const res = await api.put<BarOrder>(`/bar/orders/${orderId}/adjustment`, { adjustment })
  return res.data
}

export async function getOrdersReport(filters: OrdersReportFilters): Promise<OrdersReport> {
  const params: Record<string, string> = {}
  for (const [k, v] of Object.entries(filters)) {
    if (v === undefined || v === '' || v === false) continue
    params[k] = String(v)
  }
  const res = await api.get<OrdersReport>('/bar/orders/report', { params })
  return res.data
}

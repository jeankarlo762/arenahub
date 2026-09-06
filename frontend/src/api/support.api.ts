import api from './axios'

export interface SupportTicket {
  id: string
  tenantId: string | null
  tenantName: string | null
  userId: string | null
  userName: string | null
  userEmail: string | null
  title: string
  description: string
  attachmentBase64: string | null
  attachmentName: string | null
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED'
  // Legado de resposta única (pré-chat) — só usado como fallback pro badge
  // "Respondido" em tickets antigos ainda não migrados para a thread.
  replyText: string | null
  repliedAt: string | null
  createdAt: string
  updatedAt: string
  _count?: { messages: number }
}

export interface TicketMessage {
  id: string
  ticketId: string
  authorType: 'TENANT' | 'SUPPORT'
  authorName: string | null
  body: string
  attachmentBase64: string | null
  attachmentName: string | null
  createdAt: string
}

export interface SendMessagePayload {
  body: string
  attachmentBase64?: string | null
  attachmentName?: string | null
}

export interface CreateTicketPayload {
  title: string
  description: string
  attachmentBase64?: string | null
  attachmentName?: string | null
}

export async function createSupportTicket(payload: CreateTicketPayload): Promise<SupportTicket> {
  const res = await api.post<SupportTicket>('/support/tickets', payload)
  return res.data
}

export interface TicketListResponse {
  tickets: SupportTicket[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export async function listSupportTickets(params?: {
  status?: string
  tenantId?: string
  page?: number
  pageSize?: number
}): Promise<TicketListResponse> {
  const res = await api.get<TicketListResponse>('/superadmin/support/tickets', { params })
  return res.data
}

export async function listMyTickets(): Promise<SupportTicket[]> {
  const res = await api.get<SupportTicket[]>('/support/tickets')
  return res.data
}

export async function getMyTicket(id: string): Promise<SupportTicket> {
  const res = await api.get<SupportTicket>(`/support/tickets/${id}`)
  return res.data
}

export async function listTicketMessages(ticketId: string): Promise<TicketMessage[]> {
  const res = await api.get<TicketMessage[]>(`/support/tickets/${ticketId}/messages`)
  return res.data
}

export async function sendTicketMessage(ticketId: string, payload: SendMessagePayload): Promise<TicketMessage> {
  const res = await api.post<TicketMessage>(`/support/tickets/${ticketId}/messages`, payload)
  return res.data
}

export async function updateTicketStatus(id: string, status: string): Promise<SupportTicket> {
  const res = await api.patch<SupportTicket>(`/superadmin/support/tickets/${id}`, { status })
  return res.data
}

export async function listAdminTicketMessages(ticketId: string): Promise<TicketMessage[]> {
  const res = await api.get<TicketMessage[]>(`/superadmin/support/tickets/${ticketId}/messages`)
  return res.data
}

export async function sendAdminTicketMessage(ticketId: string, payload: SendMessagePayload): Promise<TicketMessage> {
  const res = await api.post<TicketMessage>(`/superadmin/support/tickets/${ticketId}/messages`, payload)
  return res.data
}

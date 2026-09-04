import api from './axios'
import type { Contract } from './contracts.api'
import type {
  PipelineLead, CreateLeadInput, UpdateLeadInput, ImportPreviewRow, ProvisionInput, StageConfig,
} from '../types/pipeline'

export async function listLeads(includeArchived = false): Promise<PipelineLead[]> {
  const res = await api.get<PipelineLead[]>('/superadmin/pipeline/leads', { params: { includeArchived } })
  return res.data
}

export async function getLead(id: string): Promise<PipelineLead> {
  const res = await api.get<PipelineLead>(`/superadmin/pipeline/leads/${id}`)
  return res.data
}

export async function createLead(input: CreateLeadInput): Promise<PipelineLead> {
  const res = await api.post<PipelineLead>('/superadmin/pipeline/leads', input)
  return res.data
}

export async function updateLead(id: string, input: UpdateLeadInput): Promise<PipelineLead> {
  const res = await api.patch<PipelineLead>(`/superadmin/pipeline/leads/${id}`, input)
  return res.data
}

export async function deleteLead(id: string): Promise<void> {
  await api.delete(`/superadmin/pipeline/leads/${id}`)
}

export async function archiveLead(id: string, archived = true): Promise<PipelineLead> {
  const res = await api.post<PipelineLead>(`/superadmin/pipeline/leads/${id}/archive`, { archived })
  return res.data
}

export async function changeStage(id: string, stage: string): Promise<PipelineLead> {
  const res = await api.patch<PipelineLead>(`/superadmin/pipeline/leads/${id}/stage`, { stage })
  return res.data
}

export async function createLeadContract(id: string): Promise<{ lead: PipelineLead; contract: Contract }> {
  const res = await api.post<{ lead: PipelineLead; contract: Contract }>(`/superadmin/pipeline/leads/${id}/contract`)
  return res.data
}

export async function scheduleDelivery(id: string, scheduledDeliveryAt: string, deliveryMeetLink?: string): Promise<PipelineLead> {
  const res = await api.post<PipelineLead>(`/superadmin/pipeline/leads/${id}/schedule-delivery`, { scheduledDeliveryAt, deliveryMeetLink })
  return res.data
}

export async function markDelivered(id: string): Promise<PipelineLead> {
  const res = await api.post<PipelineLead>(`/superadmin/pipeline/leads/${id}/mark-delivered`)
  return res.data
}

export async function markBriefingSent(id: string): Promise<PipelineLead> {
  const res = await api.post<PipelineLead>(`/superadmin/pipeline/leads/${id}/mark-briefing-sent`)
  return res.data
}

export async function markValidated(id: string): Promise<PipelineLead> {
  const res = await api.post<PipelineLead>(`/superadmin/pipeline/leads/${id}/mark-validated`)
  return res.data
}

export interface AutoConfigureResult {
  lead: PipelineLead
  generatedPasswords: { name: string; email: string; password: string }[]
}

export async function autoConfigure(id: string): Promise<AutoConfigureResult> {
  const res = await api.post<AutoConfigureResult>(`/superadmin/pipeline/leads/${id}/auto-configurar`)
  return res.data
}

export interface ScheduledDelivery {
  id: string
  arenaName: string
  ownerName: string | null
  scheduledDeliveryAt: string
  deliveryMeetLink: string | null
  stage: string
}

export async function listDeliveries(from: string, to: string): Promise<ScheduledDelivery[]> {
  const res = await api.get<ScheduledDelivery[]>('/superadmin/pipeline/deliveries', { params: { from, to } })
  return res.data
}

export async function toggleFollowUp(id: string, milestone: 3 | 7 | 10 | 15, done: boolean): Promise<PipelineLead> {
  const res = await api.patch<PipelineLead>(`/superadmin/pipeline/leads/${id}/followup`, { milestone, done })
  return res.data
}

export async function provisionLead(id: string, input: ProvisionInput): Promise<PipelineLead> {
  const res = await api.post<PipelineLead>(`/superadmin/pipeline/leads/${id}/provision`, input)
  return res.data
}

// Cria o tenant a partir dos dados já coletados no briefing de Cadastro
// (arenaName/email/phone/etc no próprio lead) — sem exigir quadras/horários
// ainda. A configuração técnica completa continua sendo feita depois, via
// provisionLead, usando o tenant já criado aqui.
export async function createTenantFromLead(id: string): Promise<PipelineLead> {
  const res = await api.post<PipelineLead>(`/superadmin/pipeline/leads/${id}/create-tenant`)
  return res.data
}

export async function listStageConfigs(): Promise<StageConfig[]> {
  const res = await api.get<StageConfig[]>('/superadmin/pipeline/stages')
  return res.data
}

export async function setStageColor(stageKey: string, color: string): Promise<StageConfig[]> {
  const res = await api.patch<StageConfig[]>(`/superadmin/pipeline/stages/${stageKey}/color`, { color })
  return res.data
}

export async function importPreview(file: File): Promise<ImportPreviewRow[]> {
  const formData = new FormData()
  formData.append('file', file)
  const res = await api.post<{ rows: ImportPreviewRow[] }>('/superadmin/pipeline/import-preview', formData, {
    headers: { 'Content-Type': undefined },
  })
  return res.data.rows
}

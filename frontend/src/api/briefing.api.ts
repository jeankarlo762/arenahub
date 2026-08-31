import api from './axios'

export type BriefingTemplateType = 'CADASTRO' | 'TECNICO'

// TEXT..DATE são genéricos (texto livre). Os 4 seguintes só valem em
// templates type="TECNICO" — viram um bloco estruturado que alimenta o
// provisionamento real do tenant (mesmo shape de ProvisionCourtInput etc,
// ver frontend/src/types/pipeline.ts).
export type BriefingFieldType =
  | 'TEXT' | 'TEXTAREA' | 'NUMBER' | 'SELECT' | 'MULTISELECT' | 'BOOLEAN' | 'DATE'
  | 'COURTS_LIST' | 'BUSINESS_HOURS' | 'PAYMENT_FEES' | 'BAR_PRODUCTS'
  | 'USERS' | 'TIME_PERIODS' | 'COUPONS' | 'BAR_CATEGORIES'
  | 'BUSINESS_INFO'

export interface BriefingField {
  id: string
  templateId: string
  position: number
  label: string
  helpText: string | null
  fieldType: BriefingFieldType
  // JSON string bruto ({["op1","op2"]}) — só preenchido pra SELECT/MULTISELECT.
  // O backend não devolve já parseado; use parseFieldOptions() abaixo.
  options: string | null
  required: boolean
  createdAt: string
  updatedAt: string
}

export interface BriefingTemplate {
  id: string
  type: BriefingTemplateType
  name: string
  active: boolean
  fields: BriefingField[]
  createdAt: string
  updatedAt: string
}

export interface BriefingResponse {
  id: string
  leadId: string
  templateId: string
  type: BriefingTemplateType
  answers: Record<string, unknown>
  submittedAt: string
}

export interface CreateBriefingTemplateInput {
  type: BriefingTemplateType
  name: string
}

export interface CreateBriefingFieldInput {
  label: string
  helpText?: string
  fieldType: BriefingFieldType
  options?: string[]
  required?: boolean
}

export type UpdateBriefingFieldInput = Partial<CreateBriefingFieldInput>

export function parseFieldOptions(field: Pick<BriefingField, 'options'>): string[] {
  if (!field.options) return []
  try {
    const parsed = JSON.parse(field.options)
    return Array.isArray(parsed) ? parsed.map(String) : []
  } catch {
    return []
  }
}

export async function listTemplates(): Promise<BriefingTemplate[]> {
  const res = await api.get<BriefingTemplate[]>('/superadmin/briefing/templates')
  return res.data
}

export async function getTemplate(id: string): Promise<BriefingTemplate> {
  const res = await api.get<BriefingTemplate>(`/superadmin/briefing/templates/${id}`)
  return res.data
}

export async function createTemplate(input: CreateBriefingTemplateInput): Promise<BriefingTemplate> {
  const res = await api.post<BriefingTemplate>('/superadmin/briefing/templates', input)
  return res.data
}

export async function setTemplateActive(id: string, active: boolean): Promise<BriefingTemplate> {
  const res = await api.patch<BriefingTemplate>(`/superadmin/briefing/templates/${id}/active`, { active })
  return res.data
}

export async function deleteTemplate(id: string): Promise<void> {
  await api.delete(`/superadmin/briefing/templates/${id}`)
}

export async function addField(templateId: string, input: CreateBriefingFieldInput): Promise<BriefingField> {
  const res = await api.post<BriefingField>(`/superadmin/briefing/templates/${templateId}/fields`, input)
  return res.data
}

// Nota: a rota de update/delete de campo é achatada (/fields/:id), sem o
// templateId no path — mesmo padrão exposto por backend/src/routes/briefing.routes.ts.
export async function updateField(fieldId: string, input: UpdateBriefingFieldInput): Promise<BriefingField> {
  const res = await api.patch<BriefingField>(`/superadmin/briefing/fields/${fieldId}`, input)
  return res.data
}

export async function deleteField(fieldId: string): Promise<void> {
  await api.delete(`/superadmin/briefing/fields/${fieldId}`)
}

export async function reorderFields(templateId: string, fieldIds: string[]): Promise<BriefingTemplate> {
  const res = await api.post<BriefingTemplate>(`/superadmin/briefing/templates/${templateId}/fields/reorder`, { fieldIds })
  return res.data
}

export async function getLeadResponses(leadId: string): Promise<BriefingResponse[]> {
  const res = await api.get<BriefingResponse[]>(`/superadmin/briefing/leads/${leadId}/responses`)
  return res.data
}

export async function generateBriefingLink(leadId: string): Promise<{ token: string; url: string }> {
  const res = await api.post<{ token: string; url: string }>(`/superadmin/briefing/leads/${leadId}/briefing-link`)
  return res.data
}

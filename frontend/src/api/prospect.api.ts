import api from './axios'

export type ProspectStatus = 'PROSPECT' | 'CONTACTED' | 'NOT_INTERESTED' | 'CONVERTED'

export interface Prospect {
  id: string
  arenaName: string
  state: string | null
  city: string | null
  address: string | null
  contactName: string | null
  whatsapp: string
  instagram: string | null
  website: string | null
  googleMapsUrl: string | null
  sports: string | null
  courtsInfo: string | null
  currentSystem: string | null
  status: ProspectStatus
  notes: string | null
  createdAt: string
  updatedAt: string
}

export async function listProspects(params?: { status?: string; state?: string; search?: string }): Promise<Prospect[]> {
  const res = await api.get<Prospect[]>('/superadmin/prospects', { params })
  return res.data
}

export async function updateProspectStatus(id: string, status: ProspectStatus): Promise<Prospect> {
  const res = await api.patch<Prospect>(`/superadmin/prospects/${id}/status`, { status })
  return res.data
}

export async function deleteProspect(id: string): Promise<void> {
  await api.delete(`/superadmin/prospects/${id}`)
}

// Linha vinda da prévia de importação (planilha .csv/.xlsx) — ainda editável
// antes de confirmar; `warnings` sinaliza o que faltou reconhecer na coluna.
export interface ImportProspectRow {
  arenaName: string
  state: string | null
  city: string | null
  address: string | null
  contactName: string | null
  whatsapp: string
  instagram: string | null
  website: string | null
  googleMapsUrl: string | null
  sports: string | null
  courtsInfo: string | null
  currentSystem: string | null
  warnings: string[]
}

export interface ImportPreviewResult {
  rows: ImportProspectRow[]
  totalRows: number
  truncated: boolean
}

export async function importProspectsPreview(file: File): Promise<ImportPreviewResult> {
  const formData = new FormData()
  formData.append('file', file)
  const res = await api.post<ImportPreviewResult>('/superadmin/prospects/import-preview', formData, {
    headers: { 'Content-Type': undefined },
  })
  return res.data
}

export async function importProspects(rows: ImportProspectRow[]): Promise<{ created: number; skipped: number }> {
  const res = await api.post<{ created: number; skipped: number }>('/superadmin/prospects/import', {
    rows: rows.map(({ warnings: _warnings, ...rest }) => rest),
  })
  return res.data
}

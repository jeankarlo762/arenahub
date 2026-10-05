import api from './axios'

export type StatusSite =
  | 'sem_site' | 'so_instagram' | 'so_facebook' | 'link_bio' | 'so_ota' | 'site_proprio' | 'fora_do_ar' | 'sem_https' | 'certificado_invalido' | 'verificar'
export type SiteHealth = 'ok' | 'fora_do_ar' | 'sem_https' | 'dominio_parado' | 'certificado_invalido'

export interface LinksEncontrados {
  instagram?: string
  whatsapp?: string
  linktree?: string
  booking?: string
  outros?: string[]
}
export type StatusContato =
  | 'nao_contatado' | 'contato_1' | 'contato_2' | 'contato_3' | 'sem_retorno' | 'negociando' | 'fechado' | 'recusado'

export type Responsavel = 'Max' | 'Jean'

export interface Nicho {
  id: string
  nome: string
  createdAt: string
}

export interface Lead {
  id: string
  placeId: string | null
  nichoId: string | null
  arenaName: string
  city: string | null
  state: string | null
  address: string | null
  whatsapp: string | null
  phoneE164: string | null
  phoneCountry: string | null
  phoneMobile: boolean | null
  ownerGroupSize?: number
  ownerGroupNames?: string[]
  instagram: string | null
  website: string | null
  destinoReal: string | null
  siteUrl: string | null
  linksEncontrados: LinksEncontrados | null
  fonte: 'maps' | 'linktree' | null
  verificadoEm: string | null
  statusSite: StatusSite
  siteStatus: SiteHealth | null
  siteCheckReason: string | null
  foundSiteCheckReason: string | null
  instagramHandle: string | null
  foundWebsite: string | null
  instagramVerificar: boolean
  foundWebsiteVerificar: boolean
  foundSiteStatus: SiteHealth | null
  foundWebsiteSource: 'busca' | 'link_na_bio' | 'manual' | null
  instagramManual: boolean
  siteManual: boolean
  enrichedAt: string | null
  leadScore: number
  avaliacao: number | null
  numAvaliacoes: number | null
  googleMapsUrl: string | null
  status: StatusContato
  notes: string | null
  responsavel: Responsavel | null
  createdAt: string
}

export interface BuscaResultado {
  cidades: string[]
  encontrados: number
  novos: number
  duplicados: number
  atualizados: number
}

export async function listNichos(): Promise<Nicho[]> {
  const res = await api.get<Nicho[]>('/superadmin/nichos')
  return res.data
}

export async function createNicho(nome: string): Promise<Nicho> {
  const res = await api.post<Nicho>('/superadmin/nichos', { nome })
  return res.data
}

export async function deleteNicho(id: string): Promise<void> {
  await api.delete(`/superadmin/nichos/${id}`)
}

// Cidades que têm lead — de um nicho ou de todos (sem nichoId).
export async function listCidades(nichoId?: string, estado?: string): Promise<string[]> {
  const res = await api.get<string[]>('/superadmin/leads/cidades', { params: { ...(nichoId ? { nichoId } : {}), ...(estado ? { estado } : {}) } })
  return res.data
}

export async function listEstados(nichoId?: string): Promise<string[]> {
  const res = await api.get<string[]>('/superadmin/leads/estados', { params: nichoId ? { nichoId } : {} })
  return res.data
}

export async function listLeads(nichoId: string): Promise<Lead[]> {
  const res = await api.get<Lead[]>('/superadmin/leads', { params: { nichoId } })
  return res.data
}

// Exclui vários leads de uma vez; devolve quantos foram removidos.
export async function deleteLeads(ids: string[]): Promise<number> {
  const res = await api.post<{ deleted: number }>('/superadmin/leads/delete-many', { ids })
  return res.data.deleted
}

// Baixa a planilha dos leads da aba (respeitando os filtros informados).
export async function exportLeads(
  nichoId: string,
  format: 'csv' | 'xlsx',
  filters: {
    statusSite?: StatusSite[]
    status?: StatusContato
    cidade?: string
    estado?: string
    avaliacaoMin?: number
    numAvaliacoesMin?: number
    numAvaliacoesMax?: number
    somenteCelular?: boolean
    somenteSemSiteNenhum?: boolean
    responsavel?: Responsavel | 'nenhum'
  } = {},
): Promise<void> {
  const { statusSite, ...rest } = filters
  const res = await api.get<Blob>('/superadmin/leads/export', {
    params: { nichoId, format, ...rest, ...(statusSite?.length ? { statusSite: statusSite.join(',') } : {}) },
    responseType: 'blob',
  })
  const match = /filename="([^"]+)"/.exec(String(res.headers['content-disposition'] ?? ''))
  const url = URL.createObjectURL(res.data)
  const a = document.createElement('a')
  a.href = url
  a.download = match?.[1] ?? `leads.${format}`
  a.click()
  URL.revokeObjectURL(url)
}

export async function buscarLeads(nichoId: string, cidades: string): Promise<BuscaResultado> {
  const res = await api.post<BuscaResultado>('/superadmin/leads/buscar', { nichoId, cidades })
  return res.data
}

export async function updateLead(id: string, data: { status?: StatusContato; notes?: string | null; responsavel?: Responsavel | null; foundWebsite?: string | null; instagramHandle?: string | null }): Promise<Lead> {
  const res = await api.patch<Lead>(`/superadmin/leads/${id}`, data)
  return res.data
}

// Força reclassificação da presença digital do lead (ignora cache de 30 dias).
export async function reverificarLead(id: string): Promise<void> {
  await api.post(`/superadmin/leads/${id}/reverificar`)
}

// Botão "Enriquecer" da aba: busca web + health check + score em segundo plano.
export async function enriquecerNicho(nichoId: string): Promise<{ enfileirados: number; buscaConfigurada: boolean }> {
  const res = await api.post<{ enfileirados: number; buscaConfigurada: boolean }>('/superadmin/leads/enriquecer', { nichoId })
  return res.data
}

export async function bulkUpdateStatus(ids: string[], status: StatusContato): Promise<{ updated: number }> {
  const res = await api.patch<{ updated: number }>('/superadmin/leads/bulk-status', { ids, status })
  return res.data
}

export async function bulkUpdateResponsavel(ids: string[], responsavel: Responsavel | null): Promise<{ updated: number }> {
  const res = await api.patch<{ updated: number }>('/superadmin/leads/bulk-responsavel', { ids, responsavel })
  return res.data
}

export interface Quota {
  usadas: number
  limite: number
}

export async function getQuota(): Promise<Quota> {
  const res = await api.get<Quota>('/superadmin/leads/quota')
  return res.data
}

export interface BuscaRecente {
  cidade: string
  diasAtras: number
}

export async function buscasRecentes(nichoId: string, cidades: string): Promise<BuscaRecente[]> {
  const res = await api.get<BuscaRecente[]>('/superadmin/leads/buscas-recentes', { params: { nichoId, cidades } })
  return res.data
}

// Linha vinda da prévia de importação (planilha .csv/.xlsx) — ainda editável
// antes de confirmar; `warnings` sinaliza o que faltou reconhecer na coluna.
export interface ImportLeadRow {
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
  rows: ImportLeadRow[]
  totalRows: number
  truncated: boolean
}

export async function importLeadsPreview(file: File): Promise<ImportPreviewResult> {
  const formData = new FormData()
  formData.append('file', file)
  const res = await api.post<ImportPreviewResult>('/superadmin/leads/import-preview', formData, {
    headers: { 'Content-Type': undefined },
  })
  return res.data
}

export async function importLeads(nichoId: string, rows: ImportLeadRow[]): Promise<{ created: number; skipped: number }> {
  const res = await api.post<{ created: number; skipped: number }>('/superadmin/leads/import', {
    nichoId,
    rows: rows.map(({ warnings: _warnings, ...rest }) => rest),
  })
  return res.data
}

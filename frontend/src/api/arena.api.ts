import api from './axios'

export interface ArenaInfo {
  name: string | null
  city: string | null
  /** Logo da arena (Configurações > Geral); null = ainda não cadastrada. */
  logoId: string | null
}

export interface ArenaUnit {
  id: string
  name: string
  address: string | null
  active: boolean
}

// Disparado depois de trocar/remover a logo, para o seletor da barra lateral buscar a arena de novo.
export const ARENA_UPDATED_EVENT = 'arena-updated'

// A imagem é servida pela rota pública (o <img> não manda o token). Cada envio gera um id novo.
export function arenaLogoUrl(logoId: string): string {
  const base = import.meta.env.VITE_API_URL ?? ''
  return `${base}/api/public/arena-logos/${logoId}`
}

export async function setArenaLogo(data: string): Promise<{ logoId: string }> {
  const res = await api.put<{ logoId: string }>('/settings/logo', { data })
  return res.data
}

export async function removeArenaLogo(): Promise<void> {
  await api.delete('/settings/logo')
}

export async function getArena(): Promise<ArenaInfo | null> {
  const res = await api.get<ArenaInfo | null>('/settings/arena')
  return res.data
}

export async function listUnits(): Promise<ArenaUnit[]> {
  const res = await api.get<ArenaUnit[]>('/units')
  return res.data
}

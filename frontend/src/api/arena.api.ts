import api from './axios'

export interface ArenaInfo {
  name: string | null
  city: string | null
  photoId: string | null
}

export interface ArenaUnit {
  id: string
  name: string
  address: string | null
  active: boolean
}

export async function getArena(): Promise<ArenaInfo | null> {
  const res = await api.get<ArenaInfo | null>('/settings/arena')
  return res.data
}

export async function listUnits(): Promise<ArenaUnit[]> {
  const res = await api.get<ArenaUnit[]>('/units')
  return res.data
}

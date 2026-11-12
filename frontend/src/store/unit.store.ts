import { create } from 'zustand'

const KEY = 'unitId'

function read(): string | null {
  try { return localStorage.getItem(KEY) } catch { return null }
}

interface UnitState {
  // null = "Todas as unidades" (visão agregada, sem header x-unit-id)
  unitId: string | null
  setUnitId: (id: string | null) => void
}

export const useUnitStore = create<UnitState>((set) => ({
  unitId: read(),
  setUnitId: (id) => {
    try { if (id) localStorage.setItem(KEY, id); else localStorage.removeItem(KEY) } catch { /* sem localStorage */ }
    set({ unitId: id })
  },
}))

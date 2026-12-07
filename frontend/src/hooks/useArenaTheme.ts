import { useEffect } from 'react'
import * as arenaApi from '../api/arena.api'
import { applyArenaTheme, applyCachedArenaTheme } from '../utils/arenaTheme'

// Aplica as cores da arena (Configurações → Estabelecimento) no painel. Roda no Layout de cada página;
// relê quando o Estabelecimento é salvo (ARENA_UPDATED_EVENT).
let cachedApplied = false

export function useArenaTheme() {
  useEffect(() => {
    if (!cachedApplied) {
      applyCachedArenaTheme()
      cachedApplied = true
    }
    let alive = true
    const load = () => {
      arenaApi.getArena()
        .then((arena) => { if (alive) applyArenaTheme(arena?.brand ?? null) })
        .catch(() => { /* sem resposta: mantém o tema atual */ })
    }
    load()
    window.addEventListener(arenaApi.ARENA_UPDATED_EVENT, load)
    return () => {
      alive = false
      window.removeEventListener(arenaApi.ARENA_UPDATED_EVENT, load)
    }
  }, [])
}

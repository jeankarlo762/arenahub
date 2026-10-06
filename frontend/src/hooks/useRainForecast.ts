import { useEffect, useState } from 'react'
import * as weatherApi from '../api/weather.api'
import type { RainForecast } from '../api/weather.api'

// Previsão compartilhada entre todos os componentes da tela: uma única
// requisição, reaproveitada por 15 minutos.
const TTL_MS = 15 * 60 * 1000
let cached: { at: number; data: RainForecast } | null = null
let inflight: Promise<RainForecast | null> | null = null
const listeners = new Set<(f: RainForecast | null) => void>()

function load(): Promise<RainForecast | null> {
  if (cached && Date.now() - cached.at < TTL_MS) return Promise.resolve(cached.data)
  if (!inflight) {
    inflight = weatherApi
      .getRainForecast()
      .then((data) => {
        cached = { at: Date.now(), data }
        return data
      })
      .catch(() => null) // previsão é opcional: falhou, o indicador simplesmente não aparece
      .finally(() => { inflight = null })
  }
  return inflight
}

/** Limpa o cache (ex.: depois de mudar a cidade em Configurações). */
export function invalidateRainForecastCache() {
  cached = null
  load().then((data) => listeners.forEach((fn) => fn(data)))
}

export function useRainForecast(): RainForecast | null {
  const [forecast, setForecast] = useState<RainForecast | null>(cached?.data ?? null)

  useEffect(() => {
    let active = true
    load().then((data) => { if (active) setForecast(data) })
    listeners.add(setForecast)
    return () => { active = false; listeners.delete(setForecast) }
  }, [])

  return forecast
}

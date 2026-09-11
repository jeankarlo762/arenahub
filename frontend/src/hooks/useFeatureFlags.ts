import { useEffect, useState } from 'react'
import * as settingsApi from '../api/settings.api'
import { DEFAULT_FEATURE_FLAGS, type FeatureFlagKey, type FeatureFlags } from '../config/featureFlags'

// Cache simples em módulo — evita refazer a chamada toda vez que um
// componente que só lê uma flag (ex.: aba de Marketing) monta.
let cache: FeatureFlags | null = null
let inFlight: Promise<FeatureFlags> | null = null

async function load(): Promise<FeatureFlags> {
  if (cache) return cache
  if (!inFlight) {
    inFlight = settingsApi
      .getFeatureFlags()
      .then((flags) => {
        cache = { ...DEFAULT_FEATURE_FLAGS, ...flags }
        return cache
      })
      .catch(() => DEFAULT_FEATURE_FLAGS)
  }
  return inFlight
}

export function invalidateFeatureFlagsCache() {
  cache = null
  inFlight = null
}

export function useFeatureFlags(): { flags: FeatureFlags; loading: boolean } {
  const [flags, setFlags] = useState<FeatureFlags>(cache ?? DEFAULT_FEATURE_FLAGS)
  const [loading, setLoading] = useState(!cache)

  useEffect(() => {
    let cancelled = false
    load().then((f) => {
      if (!cancelled) {
        setFlags(f)
        setLoading(false)
      }
    })
    return () => { cancelled = true }
  }, [])

  return { flags, loading }
}

export function useFeatureFlag(key: FeatureFlagKey): boolean {
  return useFeatureFlags().flags[key]
}

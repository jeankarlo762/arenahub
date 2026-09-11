import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Sliders } from 'lucide-react'
import { Spinner } from '../../components/ui/Spinner'
import * as settingsApi from '../../api/settings.api'
import { FEATURE_FLAG_GROUPS, DEFAULT_FEATURE_FLAGS, type FeatureFlagKey, type FeatureFlags } from '../../config/featureFlags'
import { invalidateFeatureFlagsCache } from '../../hooks/useFeatureFlags'
import { errMsg } from '../../utils/apiError'

export function GeneralTab() {
  const [flags, setFlags] = useState<FeatureFlags>(DEFAULT_FEATURE_FLAGS)
  const [loading, setLoading] = useState(true)
  const [savingKey, setSavingKey] = useState<FeatureFlagKey | null>(null)

  useEffect(() => {
    settingsApi.getFeatureFlags()
      .then(setFlags)
      .catch(() => toast.error('Erro ao carregar configurações gerais'))
      .finally(() => setLoading(false))
  }, [])

  async function toggle(key: FeatureFlagKey) {
    const next = !flags[key]
    setFlags((prev) => ({ ...prev, [key]: next }))
    setSavingKey(key)
    try {
      const saved = await settingsApi.setFeatureFlags({ [key]: next })
      setFlags(saved)
      invalidateFeatureFlagsCache()
    } catch (err) {
      setFlags((prev) => ({ ...prev, [key]: !next }))
      toast.error(errMsg(err) ?? 'Erro ao salvar')
    } finally {
      setSavingKey(null)
    }
  }

  if (loading) {
    return <div className="flex justify-center py-16"><Spinner size="lg" className="text-orange-500" /></div>
  }

  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 bg-orange-500 rounded-xl flex items-center justify-center shrink-0">
          <Sliders size={18} className="text-white" />
        </div>
        <div>
          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Configurações gerais</p>
          <p className="text-xs text-gray-400 dark:text-gray-500">Ligue ou desligue funções específicas dentro de cada módulo</p>
        </div>
      </div>

      {FEATURE_FLAG_GROUPS.map((group) => (
        <div key={group.module} className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden">
          <div className="px-5 py-3 border-b border-gray-100 dark:border-gray-800">
            <p className="text-sm font-semibold text-gray-700 dark:text-gray-200">{group.module}</p>
          </div>
          <div className="px-5 py-2 flex flex-col divide-y divide-gray-100 dark:divide-gray-800">
            {group.flags.map((flag) => (
              <div key={flag.key} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-800 dark:text-gray-100">{flag.label}</p>
                  <p className="text-xs text-gray-400 dark:text-gray-500">{flag.description}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={flags[flag.key]}
                  disabled={savingKey === flag.key}
                  onClick={() => toggle(flag.key)}
                  className={`relative shrink-0 w-11 h-6 rounded-full transition-colors disabled:opacity-50 ${
                    flags[flag.key] ? 'bg-orange-500' : 'bg-gray-300 dark:bg-gray-600'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                      flags[flag.key] ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

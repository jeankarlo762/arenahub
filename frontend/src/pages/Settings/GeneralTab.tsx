import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Sliders, AlertTriangle, RotateCcw } from 'lucide-react'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { Input } from '../../components/ui/Input'
import * as settingsApi from '../../api/settings.api'
import { FEATURE_FLAG_GROUPS, DEFAULT_FEATURE_FLAGS, type FeatureFlagKey, type FeatureFlags } from '../../config/featureFlags'
import { invalidateFeatureFlagsCache } from '../../hooks/useFeatureFlags'
import { errMsg } from '../../utils/apiError'
import { WeatherCityCard } from './WeatherCityCard'

export function GeneralTab() {
  const [flags, setFlags] = useState<FeatureFlags>(DEFAULT_FEATURE_FLAGS)
  const [loading, setLoading] = useState(true)
  const [savingKey, setSavingKey] = useState<FeatureFlagKey | null>(null)
  const [resetOpen, setResetOpen] = useState(false)
  const [resetText, setResetText] = useState('')
  const [resetting, setResetting] = useState(false)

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

  async function handleReset() {
    setResetting(true)
    try {
      await settingsApi.resetSystem()
      toast.success('Sistema resetado. Todas as informações da arena foram apagadas.')
      // Recarrega tudo (caches de quadras, funções, etc. ficaram obsoletos).
      setTimeout(() => window.location.assign('/'), 1200)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao resetar o sistema')
      setResetting(false)
    }
  }

  function closeReset() {
    if (resetting) return
    setResetOpen(false)
    setResetText('')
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

      <WeatherCityCard />

      {/* Zona de perigo */}
      <div className="border border-red-200 dark:border-red-900/50 rounded-2xl overflow-hidden">
        <div className="px-5 py-3 bg-red-50 dark:bg-red-900/10 border-b border-red-200 dark:border-red-900/50 flex items-center gap-2">
          <AlertTriangle size={15} className="text-red-500" />
          <p className="text-sm font-semibold text-red-700 dark:text-red-400">Zona de perigo</p>
        </div>
        <div className="px-5 py-4 flex items-center justify-between gap-4 flex-wrap">
          <div className="min-w-0">
            <p className="text-sm font-medium text-gray-800 dark:text-gray-100">Resetar sistema</p>
            <p className="text-xs text-gray-400 dark:text-gray-500">
              Apaga todas as informações desta arena e deixa o sistema como novo. Não pode ser desfeito.
            </p>
          </div>
          <Button variant="danger" onClick={() => setResetOpen(true)}>
            <RotateCcw size={15} /> Resetar sistema
          </Button>
        </div>
      </div>

      <Modal
        open={resetOpen}
        onClose={closeReset}
        title="Resetar sistema"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={closeReset} disabled={resetting}>Cancelar</Button>
            <Button variant="danger" onClick={handleReset} loading={resetting} disabled={resetText.trim().toUpperCase() !== 'RESETAR'}>
              Sim, resetar tudo
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex gap-3 rounded-xl bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-900/50 p-3">
            <AlertTriangle size={18} className="text-red-500 shrink-0 mt-0.5" />
            <p className="text-sm text-red-700 dark:text-red-400 font-medium">
              Você tem certeza que deseja resetar o sistema? Isso vai apagar TODAS as informações desta arena e não pode ser desfeito.
            </p>
          </div>
          <div className="text-sm text-gray-600 dark:text-gray-400 flex flex-col gap-1.5">
            <p className="font-medium text-gray-800 dark:text-gray-200">Será apagado:</p>
            <ul className="list-disc pl-5 flex flex-col gap-0.5">
              <li>Agendamentos e pagamentos</li>
              <li>Mensalistas e mensalidades</li>
              <li>Clientes</li>
              <li>Bar: comandas, produtos e categorias</li>
              <li>Torneios e jogadores</li>
              <li>Cupons e promoções</li>
              <li>Quadras, horários, turnos e taxas</li>
              <li>Landing page e unidades</li>
            </ul>
            <p className="mt-1">
              Continuam: sua conta e os usuários (logins), os módulos contratados, as conexões (WhatsApp e cobrança) e o histórico de auditoria.
            </p>
          </div>
          <Input
            label='Para confirmar, digite RESETAR'
            value={resetText}
            onChange={(e) => setResetText(e.target.value)}
            placeholder="RESETAR"
            autoComplete="off"
          />
        </div>
      </Modal>
    </div>
  )
}

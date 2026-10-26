import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Sliders, AlertTriangle, RotateCcw } from 'lucide-react'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { Input } from '../../components/ui/Input'
import * as settingsApi from '../../api/settings.api'
import { SETTINGS_MODULES, DEFAULT_FEATURE_FLAGS, type FeatureFlagKey, type FeatureFlags, type SettingsModuleKey } from '../../config/featureFlags'
import { cn } from '../../utils/cn'
import { invalidateFeatureFlagsCache } from '../../hooks/useFeatureFlags'
import { errMsg } from '../../utils/apiError'
import { WeatherCityCard } from './WeatherCityCard'
import { ArenaLogoCard } from './ArenaLogoCard'

export function GeneralTab() {
  const [flags, setFlags] = useState<FeatureFlags>(DEFAULT_FEATURE_FLAGS)
  const [loading, setLoading] = useState(true)
  const [savingKey, setSavingKey] = useState<FeatureFlagKey | null>(null)
  const [moduleKey, setModuleKey] = useState<SettingsModuleKey>('general')
  const activeModule = SETTINGS_MODULES.find((m) => m.key === moduleKey) ?? SETTINGS_MODULES[0]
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
    return <div className="flex justify-center py-16"><Spinner size="lg" className="text-link" /></div>
  }

  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 bg-orange-500 rounded-xl flex items-center justify-center shrink-0">
          <Sliders size={18} className="text-white" />
        </div>
        <div>
          <p className="text-base font-bold italic text-fg">Configurações gerais</p>
          <p className="text-xs text-fg-muted">Ligue ou desligue funções específicas dentro de cada módulo</p>
        </div>
      </div>

      <div className="bg-surface border border-border rounded-xl shadow-card overflow-hidden">
        {/* Módulos — ordem fixa; cada opção fica no módulo a que pertence */}
        <div className="px-4 py-3 border-b border-border flex gap-1.5 flex-wrap" role="tablist" aria-label="Módulos">
          {SETTINGS_MODULES.map((m) => (
            <button
              key={m.key}
              type="button"
              role="tab"
              aria-selected={m.key === moduleKey}
              onClick={() => setModuleKey(m.key)}
              className={cn(
                'px-3 h-8 rounded-full text-xs font-semibold italic transition-colors inline-flex items-center gap-1.5',
                m.key === moduleKey ? 'bg-fg text-background' : 'bg-surface-hover text-fg-muted hover:text-fg',
              )}
            >
              {m.label}
              {m.flags.length > 0 && (
                <span className={cn('text-[10px] font-bold not-italic', m.key === moduleKey ? 'opacity-70' : 'text-orange-500')}>
                  {m.flags.length}
                </span>
              )}
            </button>
          ))}
        </div>
        <div className="px-5 py-2 flex flex-col divide-y divide-border" role="tabpanel">
          {activeModule.flags.length === 0 ? (
            <p className="text-sm text-fg-muted py-6 text-center">
              Nenhuma opção específica em {activeModule.label} ainda.
            </p>
          ) : (
            activeModule.flags.map((flag) => (
              <div key={flag.key} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-fg">{flag.label}</p>
                  <p className="text-xs text-fg-muted">{flag.description}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={flags[flag.key]}
                  aria-label={flag.label}
                  disabled={savingKey === flag.key}
                  onClick={() => toggle(flag.key)}
                  className={`relative shrink-0 w-11 h-6 rounded-full transition-colors disabled:opacity-50 ${
                    flags[flag.key] ? 'bg-orange-500' : 'bg-border'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 bg-surface rounded-full shadow transition-transform ${
                      flags[flag.key] ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      <ArenaLogoCard />

      <WeatherCityCard />

      {/* Zona de perigo */}
      <div className="border border-tone-red-fg/30 rounded-xl shadow-card overflow-hidden">
        <div className="px-5 py-3 bg-tone-red-bg border-b border-tone-red-fg/30 flex items-center gap-2">
          <AlertTriangle size={15} className="text-tone-red-fg" />
          <p className="text-base font-bold italic text-tone-red-fg">Zona de perigo</p>
        </div>
        <div className="px-5 py-4 flex items-center justify-between gap-4 flex-wrap">
          <div className="min-w-0">
            <p className="text-sm font-medium text-fg">Resetar sistema</p>
            <p className="text-xs text-fg-muted">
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
          <div className="flex gap-3 rounded-xl bg-tone-red-bg border border-tone-red-fg/30 p-3">
            <AlertTriangle size={18} className="text-tone-red-fg shrink-0 mt-0.5" />
            <p className="text-sm text-tone-red-fg font-medium">
              Você tem certeza que deseja resetar o sistema? Isso vai apagar TODAS as informações desta arena e não pode ser desfeito.
            </p>
          </div>
          <div className="text-sm text-fg-muted flex flex-col gap-1.5">
            <p className="font-medium text-fg">Será apagado:</p>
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

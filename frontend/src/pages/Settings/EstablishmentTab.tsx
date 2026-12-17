import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Store, Clock } from 'lucide-react'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import * as arenaApi from '../../api/arena.api'
import type { Establishment } from '../../api/arena.api'
import { errMsg } from '../../utils/apiError'
import { ArenaLogoCard } from './ArenaLogoCard'
import { AppearanceCard } from './AppearanceCard'
import type { ArenaBrand } from '../../utils/arenaTheme'

// Configurações → Estabelecimento: identidade da arena (logo e aparência do sistema) e funcionamento
// (horário em que abre e fecha e duração de cada agendamento). Aparência e Funcionamento salvam
// separados — são decisões diferentes, e salvar uma não deve mexer na outra.

const EMPTY: Establishment = {
  brandPrimary: null, brandSecondary: null, brandTertiary: null, openTime: null, closeTime: null, bookingDuration: null,
}

const inputClass =
  'w-full rounded-lg border border-border bg-surface px-3 py-2 text-base text-fg focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500/30'
const labelClass = 'text-sm font-medium text-fg-muted'

type Hours = Pick<Establishment, 'openTime' | 'closeTime' | 'bookingDuration'>

const sameHours = (a: Hours, b: Hours) =>
  a.openTime === b.openTime && a.closeTime === b.closeTime && a.bookingDuration === b.bookingDuration

const brandOf = (e: Establishment): ArenaBrand => ({ primary: e.brandPrimary, secondary: e.brandSecondary, tertiary: e.brandTertiary })
const hoursOf = (e: Establishment): Hours => ({ openTime: e.openTime, closeTime: e.closeTime, bookingDuration: e.bookingDuration })

export function EstablishmentTab() {
  const [saved, setSaved] = useState<Establishment>(EMPTY)
  const [form, setForm] = useState<Hours>(EMPTY)
  const [arena, setArena] = useState<{ name: string; logoId: string | null }>({ name: 'Sua arena', logoId: null })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    Promise.all([arenaApi.getEstablishment(), arenaApi.getArena()])
      .then(([data, info]) => {
        setSaved(data)
        setForm(hoursOf(data))
        setArena({ name: info?.name ?? 'Sua arena', logoId: info?.logoId ?? null })
      })
      .catch(() => toast.error('Erro ao carregar o Estabelecimento'))
      .finally(() => setLoading(false))
  }, [])

  // Logo trocada no cartão acima: "Usar as cores da logo" passa a ler a nova.
  useEffect(() => {
    const reload = () => {
      arenaApi.getArena()
        .then((info) => setArena({ name: info?.name ?? 'Sua arena', logoId: info?.logoId ?? null }))
        .catch(() => {})
    }
    window.addEventListener(arenaApi.ARENA_UPDATED_EVENT, reload)
    return () => window.removeEventListener(arenaApi.ARENA_UPDATED_EVENT, reload)
  }, [])

  function update<K extends keyof Hours>(key: K, value: Hours[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  /**
   * Envia SÓ os campos do cartão que está salvando — o servidor mantém o resto. (Mandar o objeto inteiro
   * fazia o Funcionamento regravar as cores antigas por cima de uma Aparência recém-salva.)
   */
  async function persist(patch: Partial<Establishment>): Promise<Establishment> {
    const data = await arenaApi.saveEstablishment(patch)
    setSaved(data)
    return data
  }

  async function saveAppearance(brand: ArenaBrand) {
    try {
      await persist({ brandPrimary: brand.primary, brandSecondary: brand.secondary, brandTertiary: brand.tertiary })
      // Menu lateral e tema do sistema releem a arena: as cores novas aparecem na hora.
      window.dispatchEvent(new Event(arenaApi.ARENA_UPDATED_EVENT))
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao salvar a aparência')
      throw err
    }
  }

  const hoursPartial = (form.openTime === null) !== (form.closeTime === null)
  // Depois de definida, a duração única não volta a ficar em branco (a duração por quadra saiu das telas).
  const durationInvalid = form.bookingDuration === null
    ? saved.bookingDuration !== null
    : !Number.isInteger(form.bookingDuration) || form.bookingDuration < 15 || form.bookingDuration > 600
  const durationChanged = form.bookingDuration !== saved.bookingDuration && form.bookingDuration !== null
  const dirty = !sameHours(form, saved)

  async function save() {
    if (hoursPartial) { toast.error('Informe o horário de abrir e o de fechar (ou deixe os dois em branco)'); return }
    if (durationInvalid) { toast.error('Duração entre 15 e 600 minutos'); return }
    setSaving(true)
    try {
      const data = await persist(hoursOf({ ...saved, ...form }))
      setForm(hoursOf(data))
      toast.success('Funcionamento salvo')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao salvar o funcionamento')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <div className="flex justify-center py-16"><Spinner size="lg" className="text-link" /></div>
  }

  return (
    <div className="flex flex-col gap-6 max-w-5xl">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 bg-primary-500 rounded-xl flex items-center justify-center shrink-0">
          <Store size={18} className="text-white" />
        </div>
        <div>
          <p className="text-sm font-semibold tracking-tight text-fg">Estabelecimento</p>
          <p className="text-xs text-fg-muted">A identidade da arena no sistema e o horário de funcionamento</p>
        </div>
      </div>

      <div className="max-w-2xl">
        <ArenaLogoCard />
      </div>

      <AppearanceCard
        saved={brandOf(saved)}
        arenaName={arena.name}
        logoUrl={arena.logoId ? arenaApi.arenaLogoUrl(arena.logoId) : null}
        onSave={saveAppearance}
      />

      {/* Funcionamento */}
      <div className="bg-surface border border-border rounded-xl shadow-card overflow-hidden max-w-2xl">
        <div className="px-5 py-3 border-b border-border flex items-center gap-2">
          <Clock size={15} className="text-fg-muted" />
          <p className="text-sm font-semibold tracking-tight text-fg-muted">Funcionamento</p>
        </div>
        <div className="px-5 py-4 flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-2 gap-3 max-w-sm">
              <div className="flex flex-col gap-1">
                <label htmlFor="est-open" className={labelClass}>Abre às</label>
                <input
                  id="est-open" type="time" value={form.openTime ?? ''}
                  onChange={(e) => update('openTime', e.target.value || null)}
                  className={inputClass}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="est-close" className={labelClass}>Fecha às</label>
                <input
                  id="est-close" type="time" value={form.closeTime ?? ''}
                  onChange={(e) => update('closeTime', e.target.value || null)}
                  className={inputClass}
                />
              </div>
            </div>
            <p className="text-xs text-fg-muted">
              Limite da agenda: fora deste horário nenhum agendamento é oferecido nem aceito, no painel e no link
              público. As faixas de horário (Configurações → Horários) continuam valendo dentro dele. Fecha às 00:00 =
              meia-noite. Em branco = sem limite.
            </p>
            {hoursPartial && <p className="text-xs text-tone-red-fg">Informe os dois horários.</p>}
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-end gap-3">
              <div className="flex flex-col gap-1 w-40">
                <label htmlFor="est-duration" className={labelClass}>Duração do agendamento</label>
                <input
                  id="est-duration" type="number" min={15} max={600} step={15} inputMode="numeric"
                  value={form.bookingDuration ?? ''}
                  placeholder="Ex.: 60"
                  onChange={(e) => update('bookingDuration', e.target.value === '' ? null : Math.round(Number(e.target.value)))}
                  className={inputClass}
                />
              </div>
              <p className="text-sm text-fg-muted pb-2">minutos</p>
            </div>
            <p className="text-xs text-fg-muted">
              Uma duração só para todas as quadras: é o tempo de cada reserva e a base do valor das faixas.
            </p>
            {durationChanged && (
              <p className="text-xs text-tone-amber-fg">
                Ao salvar, todas as quadras passam a usar {form.bookingDuration} min. Reservas já feitas não mudam.
              </p>
            )}
            {durationInvalid && <p className="text-xs text-tone-red-fg">Use de 15 a 600 minutos.</p>}
          </div>

          <div>
            <Button onClick={save} loading={saving} disabled={!dirty || hoursPartial || durationInvalid}>
              Salvar funcionamento
            </Button>
          </div>
        </div>
      </div>

    </div>
  )
}

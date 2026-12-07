import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Store, Palette, Clock, RotateCcw } from 'lucide-react'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import * as arenaApi from '../../api/arena.api'
import type { Establishment } from '../../api/arena.api'
import { errMsg } from '../../utils/apiError'
import { ArenaLogoCard } from './ArenaLogoCard'

// Configurações → Estabelecimento: identidade da arena (logo e cores do painel) e funcionamento
// (horário em que abre e fecha e duração de cada agendamento).

const DEFAULT_COLORS = { brandPrimary: '#B80000', brandSecondary: '#111827', brandTertiary: '#4338CA' } as const

const COLOR_FIELDS: { key: keyof typeof DEFAULT_COLORS; label: string; hint: string }[] = [
  { key: 'brandPrimary', label: 'Cor primária', hint: 'Botões, destaques e item ativo do menu' },
  { key: 'brandSecondary', label: 'Cor secundária', hint: 'Barra lateral (menu)' },
  { key: 'brandTertiary', label: 'Terceira cor', hint: 'Gráficos e detalhes' },
]

const EMPTY: Establishment = {
  brandPrimary: null, brandSecondary: null, brandTertiary: null, openTime: null, closeTime: null, bookingDuration: null,
}

const inputClass =
  'w-full rounded-lg border border-border bg-surface px-3 py-2 text-base text-fg focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500/30'
const labelClass = 'text-sm font-medium text-fg-muted'

const HEX = /^#[0-9a-fA-F]{6}$/

function sameEstablishment(a: Establishment, b: Establishment) {
  return (Object.keys(a) as (keyof Establishment)[]).every((k) => a[k] === b[k])
}

export function EstablishmentTab() {
  const [form, setForm] = useState<Establishment>(EMPTY)
  const [saved, setSaved] = useState<Establishment>(EMPTY)
  const [hexDraft, setHexDraft] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    arenaApi.getEstablishment()
      .then((data) => { setForm(data); setSaved(data) })
      .catch(() => toast.error('Erro ao carregar o Estabelecimento'))
      .finally(() => setLoading(false))
  }, [])

  function update<K extends keyof Establishment>(key: K, value: Establishment[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  const hoursPartial = (form.openTime === null) !== (form.closeTime === null)
  // Depois de definida, a duração única não volta a ficar em branco (a duração por quadra saiu das telas).
  const durationInvalid = form.bookingDuration === null
    ? saved.bookingDuration !== null
    : !Number.isInteger(form.bookingDuration) || form.bookingDuration < 15 || form.bookingDuration > 600
  const durationChanged = form.bookingDuration !== saved.bookingDuration && form.bookingDuration !== null
  const dirty = !sameEstablishment(form, saved)

  async function save() {
    if (hoursPartial) { toast.error('Informe o horário de abrir e o de fechar (ou deixe os dois em branco)'); return }
    if (durationInvalid) { toast.error('Duração entre 15 e 600 minutos'); return }
    setSaving(true)
    try {
      const data = await arenaApi.saveEstablishment(form)
      setForm(data)
      setSaved(data)
      setHexDraft({})
      // Barra lateral e tema do painel releem a arena (cores novas na hora).
      window.dispatchEvent(new Event(arenaApi.ARENA_UPDATED_EVENT))
      toast.success('Estabelecimento salvo')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao salvar o Estabelecimento')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <div className="flex justify-center py-16"><Spinner size="lg" className="text-link" /></div>
  }

  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 bg-orange-500 rounded-xl flex items-center justify-center shrink-0">
          <Store size={18} className="text-white" />
        </div>
        <div>
          <p className="text-base font-bold italic text-fg">Estabelecimento</p>
          <p className="text-xs text-fg-muted">Logo, cores do sistema e o funcionamento da arena</p>
        </div>
      </div>

      <ArenaLogoCard />

      {/* Cores */}
      <div className="bg-surface border border-border rounded-xl shadow-card overflow-hidden">
        <div className="px-5 py-3 border-b border-border flex items-center gap-2">
          <Palette size={15} className="text-fg-muted" />
          <p className="text-base font-bold italic text-fg-muted">Cores do sistema</p>
        </div>
        <div className="px-5 py-4 flex flex-col gap-4">
          <p className="text-xs text-fg-muted">
            Valem para o painel do ArenaHub desta arena, para todos os usuários. Prefira uma cor forte na primária: o
            texto dos botões é branco.
          </p>
          {COLOR_FIELDS.map(({ key, label, hint }) => {
            const value = form[key]
            const shown = value ?? DEFAULT_COLORS[key]
            const draft = hexDraft[key] ?? shown
            return (
              <div key={key} className="flex items-center gap-3 flex-wrap">
                <input
                  type="color"
                  aria-label={label}
                  value={shown}
                  onChange={(e) => {
                    update(key, e.target.value.toUpperCase())
                    setHexDraft((d) => ({ ...d, [key]: e.target.value.toUpperCase() }))
                  }}
                  className="w-11 h-11 rounded-lg border border-border bg-surface cursor-pointer p-1"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-fg">{label}</p>
                  <p className="text-xs text-fg-muted">{hint}{value === null ? ' · padrão do ArenaHub' : ''}</p>
                </div>
                <input
                  type="text"
                  aria-label={`${label} (hex)`}
                  value={draft}
                  maxLength={7}
                  onChange={(e) => {
                    const v = e.target.value.trim()
                    setHexDraft((d) => ({ ...d, [key]: v }))
                    if (HEX.test(v)) update(key, v.toUpperCase())
                  }}
                  className={`${inputClass} w-28 font-mono text-sm uppercase`}
                />
                {value !== null && (
                  <button
                    type="button"
                    onClick={() => { update(key, null); setHexDraft((d) => ({ ...d, [key]: DEFAULT_COLORS[key] })) }}
                    className="text-xs text-fg-muted hover:text-fg inline-flex items-center gap-1"
                    title="Voltar para a cor padrão"
                  >
                    <RotateCcw size={13} /> Padrão
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Funcionamento */}
      <div className="bg-surface border border-border rounded-xl shadow-card overflow-hidden">
        <div className="px-5 py-3 border-b border-border flex items-center gap-2">
          <Clock size={15} className="text-fg-muted" />
          <p className="text-base font-bold italic text-fg-muted">Funcionamento</p>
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
        </div>
      </div>

      <div>
        <Button onClick={save} loading={saving} disabled={!dirty || hoursPartial || durationInvalid}>
          Salvar estabelecimento
        </Button>
      </div>
    </div>
  )
}

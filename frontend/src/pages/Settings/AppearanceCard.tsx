import { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { Palette, Sun, Moon, Wand2, Check, AlertTriangle, Info, RotateCcw } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { cn } from '../../utils/cn'
import { analyzeBrand, DEFAULT_BRAND, type ArenaBrand, type ThemeMode } from '../../utils/arenaTheme'
import { paletteFromLogo } from '../../utils/logoPalette'
import { ThemePreview } from './ThemePreview'
import { THEME_PRESETS, sameBrand } from './themePresets'

// Configurações → Estabelecimento → Aparência. O dono da arena coloca as cores dela no sistema:
// 1) parte de um tema pronto ou das cores da logo; 2) ajusta cada cor se quiser; 3) confere na prévia
// (claro e escuro) e salva. As correções de leitura são automáticas (utils/arenaTheme.ts) — os avisos só
// explicam o que foi ajustado ou o que não fica bom.

type Field = keyof ArenaBrand

const FIELDS: { key: Field; title: string; role: string }[] = [
  { key: 'primary', title: 'Primária', role: 'Botões, item selecionado do menu e links' },
  { key: 'secondary', title: 'Secundária', role: 'Fundo do menu lateral' },
  { key: 'tertiary', title: 'Terceira', role: 'Segunda cor dos gráficos' },
]

const HEX = /^#[0-9A-F]{6}$/

/** Cor efetiva (a escolhida ou a padrão do ArenaHub). */
const effective = (brand: ArenaBrand, key: Field) => brand[key] ?? DEFAULT_BRAND[key]

/** Sem nenhuma cor diferente da padrão, grava null (a arena segue o padrão se ele mudar um dia). */
function normalize(brand: ArenaBrand): ArenaBrand {
  const out: ArenaBrand = { primary: null, secondary: null, tertiary: null }
  for (const { key } of FIELDS) {
    const value = brand[key]
    out[key] = value && value !== DEFAULT_BRAND[key] ? value : null
  }
  return out
}

interface Props {
  saved: ArenaBrand
  arenaName: string
  logoUrl: string | null
  onSave: (brand: ArenaBrand) => Promise<void>
}

export function AppearanceCard({ saved, arenaName, logoUrl, onSave }: Props) {
  const [brand, setBrand] = useState<ArenaBrand>(saved)
  const [hexDraft, setHexDraft] = useState<Partial<Record<Field, string>>>({})
  const [mode, setMode] = useState<ThemeMode>(() => (document.documentElement.classList.contains('dark') ? 'dark' : 'light'))
  const [saving, setSaving] = useState(false)
  const [readingLogo, setReadingLogo] = useState(false)
  const [logoSuggestion, setLogoSuggestion] = useState<ArenaBrand | null>(null)

  const dirty = !sameBrand(normalize(brand), normalize(saved))
  const warnings = useMemo(() => analyzeBrand(brand), [brand])
  const isDefault = sameBrand(normalize(brand), { primary: null, secondary: null, tertiary: null })

  function choose(next: ArenaBrand) {
    setBrand(next)
    setHexDraft({})
  }

  function setColor(key: Field, value: string) {
    setBrand((prev) => ({ ...prev, [key]: value.toUpperCase() }))
  }

  async function useLogoColors() {
    if (!logoUrl) return
    setReadingLogo(true)
    try {
      const suggestion = await paletteFromLogo(logoUrl)
      if (!suggestion.primary) {
        toast.error('A logo não tem cor suficiente para sugerir um tema. Escolha um tema pronto.')
        return
      }
      setLogoSuggestion(suggestion)
      choose(suggestion)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível ler a logo')
    } finally {
      setReadingLogo(false)
    }
  }

  async function save() {
    setSaving(true)
    try {
      await onSave(normalize(brand))
      toast.success('Aparência salva para toda a equipe')
    } catch {
      // onSave já mostrou o erro.
    } finally {
      setSaving(false)
    }
  }

  const selectedPreset = THEME_PRESETS.find((p) => sameBrand(normalize(p.brand), normalize(brand)))?.key
  const fromLogo = logoSuggestion && sameBrand(normalize(logoSuggestion), normalize(brand))

  return (
    <div className="bg-surface border border-border rounded-xl shadow-card overflow-hidden">
      <div className="px-5 py-3 border-b border-border flex items-center gap-2">
        <Palette size={15} className="text-fg-muted" />
        <p className="text-sm font-semibold tracking-tight text-fg-muted">Aparência</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)] gap-6 p-5">
        {/* Prévia: no celular vem primeiro, para a escolha aparecer na hora */}
        <div className="order-first lg:order-last flex flex-col gap-2 lg:sticky lg:top-4 self-start w-full">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-fg">Prévia</p>
            <div className="inline-flex rounded-lg border border-border p-0.5" role="group" aria-label="Modo da prévia">
              {([['light', 'Claro', Sun], ['dark', 'Escuro', Moon]] as const).map(([value, label, Icon]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mode === value}
                  onClick={() => setMode(value)}
                  className={cn(
                    'inline-flex items-center gap-1 px-2.5 h-7 rounded-md text-xs font-semibold transition-colors',
                    mode === value ? 'bg-primary-500 text-on-brand' : 'text-fg-muted hover:text-fg',
                  )}
                >
                  <Icon size={12} /> {label}
                </button>
              ))}
            </div>
          </div>
          <ThemePreview brand={brand} mode={mode} arenaName={arenaName} logoUrl={logoUrl} />
          <p className="text-xs text-fg-muted">É assim que o sistema fica para toda a equipe da arena.</p>
        </div>

        <div className="flex flex-col gap-6 min-w-0">
          {/* 1. Ponto de partida */}
          <section className="flex flex-col gap-3" aria-labelledby="appearance-start">
            <div>
              <h3 id="appearance-start" className="text-sm font-semibold text-fg">Comece pelas cores da arena</h3>
              <p className="text-xs text-fg-muted">Use as cores da logo ou escolha um tema pronto. Dá para ajustar depois.</p>
            </div>

            <button
              type="button"
              onClick={useLogoColors}
              disabled={!logoUrl || readingLogo}
              className={cn(
                'flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors',
                fromLogo ? 'border-primary-500 bg-primary-soft' : 'border-border hover:bg-surface-hover',
                'disabled:opacity-60 disabled:cursor-not-allowed',
              )}
            >
              {logoUrl ? (
                <img src={logoUrl} alt="" className="w-10 h-10 rounded-lg object-contain bg-white p-0.5 border border-border shrink-0" />
              ) : (
                <span className="w-10 h-10 rounded-lg bg-surface-hover border border-border flex items-center justify-center shrink-0">
                  <Wand2 size={16} className="text-fg-muted" />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-fg">
                  {readingLogo ? 'Lendo as cores da logo…' : 'Usar as cores da logo'}
                </span>
                <span className="block text-xs text-fg-muted">
                  {logoUrl ? 'Sugere as três cores a partir da logo da arena' : 'Envie a logo da arena acima para usar esta opção'}
                </span>
              </span>
              {fromLogo && <Check size={16} className="text-link shrink-0" />}
            </button>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label="Temas prontos">
              {THEME_PRESETS.map((preset) => {
                const selected = selectedPreset === preset.key
                return (
                  <button
                    key={preset.key}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => choose(normalize(preset.brand))}
                    className={cn(
                      'group rounded-xl border p-1.5 text-left transition-colors',
                      selected ? 'border-primary-500 ring-2 ring-primary-500/25' : 'border-border hover:border-fg-muted/40',
                    )}
                  >
                    <span className="flex h-12 rounded-lg overflow-hidden border border-border" aria-hidden>
                      <span className="w-[34%]" style={{ background: preset.brand.secondary }} />
                      <span className="flex-1 bg-white flex flex-col justify-center gap-1 px-1.5">
                        <span className="h-2.5 w-3/4 rounded-full" style={{ background: preset.brand.primary }} />
                        <span className="h-1.5 w-1/2 rounded-full" style={{ background: preset.brand.tertiary }} />
                      </span>
                    </span>
                    <span className="flex items-center justify-between gap-1 px-0.5 pt-1.5">
                      <span className="text-xs font-semibold text-fg truncate">{preset.name}</span>
                      {selected && <Check size={13} className="text-link shrink-0" />}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          {/* 2. Ajuste fino */}
          <section className="flex flex-col gap-3" aria-labelledby="appearance-colors">
            <div>
              <h3 id="appearance-colors" className="text-sm font-semibold text-fg">Ajuste cada cor</h3>
              <p className="text-xs text-fg-muted">Clique na cor para escolher ou cole o código (ex.: #1D4ED8).</p>
            </div>
            <div className="flex flex-col divide-y divide-border rounded-xl border border-border">
              {FIELDS.map(({ key, title, role }) => {
                const value = effective(brand, key)
                const draft = hexDraft[key] ?? value
                const draftInvalid = !HEX.test(draft.toUpperCase())
                const fieldWarnings = warnings.filter((w) => w.field === key)
                return (
                  <div key={key} className="flex flex-col gap-2 px-3 py-3">
                    <div className="flex items-center gap-3">
                      <label className="relative w-11 h-11 rounded-xl border border-border shrink-0 cursor-pointer overflow-hidden focus-within:ring-2 focus-within:ring-primary-500/40" style={{ background: value }}>
                        <span className="sr-only">Escolher a cor {title.toLowerCase()}</span>
                        <input
                          type="color"
                          value={value}
                          onChange={(e) => { setColor(key, e.target.value); setHexDraft((d) => ({ ...d, [key]: undefined })) }}
                          className="absolute inset-0 opacity-0 cursor-pointer"
                        />
                      </label>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-fg">{title}</p>
                        <p className="text-xs text-fg-muted">{role}</p>
                      </div>
                      <input
                        type="text"
                        aria-label={`Código da cor ${title.toLowerCase()}`}
                        aria-invalid={draftInvalid}
                        value={draft}
                        maxLength={7}
                        spellCheck={false}
                        onChange={(e) => {
                          const v = e.target.value.trim().toUpperCase()
                          const withHash = v.startsWith('#') ? v : `#${v}`
                          setHexDraft((d) => ({ ...d, [key]: withHash }))
                          if (HEX.test(withHash)) setColor(key, withHash)
                        }}
                        className={cn(
                          'w-[92px] rounded-lg border bg-surface px-2.5 py-1.5 text-sm text-fg tabular-nums uppercase focus:outline-none focus:ring-1',
                          draftInvalid ? 'border-tone-red-fg focus:ring-tone-red-fg/30' : 'border-border focus:border-primary-500 focus:ring-primary-500/30',
                        )}
                      />
                    </div>
                    {fieldWarnings.map((w) => (
                      <p
                        key={w.message}
                        className={cn('flex items-start gap-1.5 text-xs', w.level === 'warning' ? 'text-tone-amber-fg' : 'text-fg-muted')}
                      >
                        {w.level === 'warning' ? <AlertTriangle size={13} className="shrink-0 mt-px" /> : <Info size={13} className="shrink-0 mt-px" />}
                        {w.message}
                      </p>
                    ))}
                  </div>
                )
              })}
            </div>
          </section>

          <div className="flex items-center gap-3 flex-wrap">
            <Button onClick={save} loading={saving} disabled={!dirty}>Salvar aparência</Button>
            {dirty && (
              <>
                <Button variant="ghost" onClick={() => choose(saved)} disabled={saving}>Descartar mudanças</Button>
                <span className="text-xs text-tone-amber-fg" aria-live="polite">As cores só mudam no sistema depois de salvar.</span>
              </>
            )}
            {!isDefault && (
              <button
                type="button"
                onClick={() => choose({ primary: null, secondary: null, tertiary: null })}
                className="ml-auto inline-flex items-center gap-1.5 text-xs font-semibold text-fg-muted hover:text-fg"
              >
                <RotateCcw size={13} /> Voltar às cores do ArenaHub
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

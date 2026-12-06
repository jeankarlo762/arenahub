import { useState, useEffect, useCallback } from 'react'
import toast from 'react-hot-toast'
import { Clock3, Flame, Plus, Trash2, Copy, RotateCcw, Info, Users } from 'lucide-react'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import * as settingsApi from '../../api/settings.api'
import * as courtsApi from '../../api/courts.api'
import type { CourtBand, CourtBandInput } from '../../api/settings.api'
import type { Court } from '../../types/court'
import { useFeatureFlags } from '../../hooks/useFeatureFlags'
import { SHIFT_PROMO_SLOT_COUNT } from '../../utils/shifts'
import { formatCurrency } from '../../utils/format'
import { errMsg } from '../../utils/apiError'
import { cn } from '../../utils/cn'
import { MoneyInput } from '../../components/ui/MoneyInput'

// Configurações → Horários: duração e faixas de horário (Manhã, Tarde, Horário
// nobre, Noite…). O PREÇO vem só da faixa — não existe valor padrão da quadra.
// Dois modos, pela opção "Definir faixas de horário individualmente por
// quadra" (Configurações → Geral → Horários):
// - desligada (padrão): um conjunto de faixas e uma duração para todas as quadras;
// - ligada: cada quadra com as próprias faixas e duração.
// Ver CourtBand em backend/prisma/schema.prisma.

interface BandDraft {
  name: string
  startTime: string
  endTime: string
  active: boolean
  premium: boolean
  price: string
  promoPrice: string
  promoLabel: string
  intervalMinutes: string
  cleanupMinutes: string
  rotating: boolean
  capacity: string
}

// Espelha DEFAULT_COURT_BANDS do backend (court-band.service.ts).
const DEFAULT_BANDS: BandDraft[] = [
  { name: 'Manhã', startTime: '06:00', endTime: '12:00', premium: false },
  { name: 'Tarde', startTime: '12:00', endTime: '18:00', premium: false },
  { name: 'Horário nobre', startTime: '18:00', endTime: '21:00', premium: true },
  { name: 'Noite', startTime: '21:00', endTime: '00:00', premium: false },
].map((b) => ({ ...b, active: true, price: '', promoPrice: '', promoLabel: '', intervalMinutes: '', cleanupMinutes: '0', rotating: false, capacity: '' }))

const inputClass =
  'w-full rounded-lg border border-border px-3 py-2 text-sm text-fg bg-surface focus:border-primary-500 focus:ring-1 focus:ring-primary-500/30 outline-none'
const labelClass = 'text-xs font-medium text-fg-muted block mb-1'

function numOrEmpty(v: number | null): string {
  return v === null || v === undefined ? '' : String(v)
}

function toDraft(b: CourtBand): BandDraft {
  return {
    name: b.name,
    startTime: b.startTime,
    endTime: b.endTime,
    active: b.active,
    premium: b.premium,
    price: numOrEmpty(b.price),
    promoPrice: numOrEmpty(b.promoPrice),
    promoLabel: b.promoLabel ?? '',
    intervalMinutes: numOrEmpty(b.intervalMinutes),
    cleanupMinutes: String(b.cleanupMinutes),
    rotating: b.rotating,
    capacity: numOrEmpty(b.capacity),
  }
}

function toInput(d: BandDraft): CourtBandInput {
  const num = (v: string) => (v.trim() === '' ? null : Number(v))
  return {
    name: d.name.trim(),
    startTime: d.startTime,
    endTime: d.endTime,
    active: d.active,
    premium: d.premium,
    price: Number(d.price),
    promoPrice: num(d.promoPrice),
    promoLabel: d.promoPrice.trim() === '' ? null : d.promoLabel.trim() || null,
    intervalMinutes: d.rotating ? null : num(d.intervalMinutes),
    cleanupMinutes: Number(d.cleanupMinutes || 0),
    // Rotativo: sem promoção de 2 horários (o valor é por pessoa).
    ...(d.rotating ? { promoPrice: null, promoLabel: null } : {}),
    rotating: d.rotating,
    capacity: d.rotating ? num(d.capacity) : null,
  }
}

export function CourtHoursSection() {
  const { flags, loading: flagsLoading } = useFeatureFlags()
  const perCourt = flags.court_specific_bands

  const [courts, setCourts] = useState<Court[]>([])
  const [courtId, setCourtId] = useState<string | null>(null)
  const [loadingCourts, setLoadingCourts] = useState(true)
  const [loadingBands, setLoadingBands] = useState(false)
  const [configured, setConfigured] = useState(true)
  const [bands, setBands] = useState<BandDraft[]>([])
  const [savedBands, setSavedBands] = useState<string>('[]')
  const [slotMinutes, setSlotMinutes] = useState('60')
  const [savedSlotMinutes, setSavedSlotMinutes] = useState('60')
  const [saving, setSaving] = useState(false)
  const [copyOpen, setCopyOpen] = useState(false)
  const [copying, setCopying] = useState(false)

  const court = courts.find((c) => c.id === courtId) ?? null

  const loadCourts = useCallback(async () => {
    setLoadingCourts(true)
    try {
      const data = (await courtsApi.listCourts()).filter((c) => c.active)
      setCourts(data)
      setCourtId((prev) => (prev && data.some((c) => c.id === prev) ? prev : data[0]?.id ?? null))
    } catch {
      toast.error('Erro ao carregar quadras')
    } finally {
      setLoadingCourts(false)
    }
  }, [])

  useEffect(() => { loadCourts() }, [loadCourts])

  function applyView(view: { configured: boolean; bands: CourtBand[] }, minutes: number) {
    const drafts = view.bands.map(toDraft)
    setBands(drafts)
    setConfigured(view.configured)
    // Sugestão ainda não salva conta como alteração pendente.
    setSavedBands(view.configured ? JSON.stringify(drafts) : '')
    setSlotMinutes(String(minutes))
    setSavedSlotMinutes(String(minutes))
  }

  const loadBands = useCallback(async () => {
    if (flagsLoading || loadingCourts) return
    if (perCourt && !court) return
    setLoadingBands(true)
    try {
      if (perCourt && court) {
        applyView(await settingsApi.getCourtBands(court.id), court.slotMinutes)
      } else {
        const view = await settingsApi.getSharedBands()
        applyView(view, view.slotMinutes)
      }
    } catch {
      toast.error('Erro ao carregar as faixas de horário')
    } finally {
      setLoadingBands(false)
    }
  }, [flagsLoading, loadingCourts, perCourt, court])

  useEffect(() => { loadBands() }, [loadBands])

  const dirty = slotMinutes !== savedSlotMinutes || JSON.stringify(bands) !== savedBands
  const duration = Number(slotMinutes) || 0

  function setBandField<K extends keyof BandDraft>(i: number, field: K, value: BandDraft[K]) {
    setBands((prev) => prev.map((b, idx) => (idx === i ? { ...b, [field]: value } : b)))
  }

  function addBand() {
    const last = bands[bands.length - 1]
    setBands((prev) => [
      ...prev,
      { ...DEFAULT_BANDS[0], name: '', startTime: last?.endTime && last.endTime !== '00:00' ? last.endTime : '08:00', endTime: '00:00' },
    ])
  }

  async function save(): Promise<boolean> {
    const minutes = Number(slotMinutes)
    if (!minutes || minutes <= 0 || !Number.isInteger(minutes)) { toast.error('Duração inválida (minutos inteiros)'); return false }
    if (bands.some((b) => !b.name.trim())) { toast.error('Dê um nome para todas as faixas'); return false }
    const noPrice = bands.find((b) => b.price.trim() === '' || isNaN(Number(b.price)) || Number(b.price) < 0)
    if (noPrice) { toast.error(`Informe o valor da faixa "${noPrice.name}"`); return false }
    setSaving(true)
    try {
      const input = bands.map(toInput)
      if (perCourt && court) {
        if (minutes !== court.slotMinutes) await courtsApi.updateCourt(court.id, { slotMinutes: minutes })
        applyView(await settingsApi.setCourtBands(court.id, input), minutes)
        if (minutes !== court.slotMinutes) await loadCourts()
        toast.success(`Horários de ${court.name} salvos`)
      } else {
        const view = await settingsApi.setSharedBands(minutes, input)
        applyView(view, view.slotMinutes)
        toast.success('Horários salvos para todas as quadras')
      }
      return true
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao salvar os horários')
      return false
    } finally {
      setSaving(false)
    }
  }

  async function copyToAll() {
    if (!court) return
    setCopying(true)
    try {
      if (dirty && !(await save())) return
      const { courts: n } = await settingsApi.copyCourtBandsToAll(court.id)
      toast.success(`Faixas copiadas para ${n} quadra${n === 1 ? '' : 's'}`)
      setCopyOpen(false)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao copiar as faixas')
    } finally {
      setCopying(false)
    }
  }

  const loading = flagsLoading || loadingCourts

  return (
    <div className="max-w-3xl bg-surface border border-border rounded-xl shadow-card overflow-hidden">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-border">
        <div className="w-9 h-9 bg-orange-500 rounded-xl flex items-center justify-center shrink-0">
          <Clock3 size={18} className="text-white" />
        </div>
        <div>
          <p className="text-base font-bold italic text-fg">Faixas de horário</p>
          <p className="text-xs text-fg-muted">
            {perCourt
              ? 'Cada quadra com as próprias faixas, intervalos e valores.'
              : 'As mesmas faixas valem para todas as quadras. Para configurar cada quadra separadamente, ligue "Definir faixas de horário individualmente por quadra" em Configurações → Geral → Horários.'}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><Spinner size="lg" className="text-link" /></div>
      ) : courts.length === 0 ? (
        <p className="text-sm text-fg-muted text-center py-10">Nenhuma quadra ativa cadastrada ainda.</p>
      ) : (
        <>
          {perCourt && (
            <div className="px-6 py-3 border-b border-border flex gap-1.5 flex-wrap" role="tablist" aria-label="Quadras">
              {courts.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="tab"
                  aria-selected={c.id === courtId}
                  disabled={saving}
                  onClick={() => {
                    if (c.id === courtId) return
                    if (dirty && !window.confirm('Há alterações não salvas nesta quadra. Trocar mesmo assim?')) return
                    setCourtId(c.id)
                  }}
                  className={cn(
                    'px-3 h-8 rounded-full text-xs font-semibold italic transition-colors',
                    c.id === courtId ? 'bg-fg text-background' : 'bg-surface-hover text-fg-muted hover:text-fg',
                  )}
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}

          <div className="px-6 py-5 flex flex-col gap-5">
            {/* Duração do serviço */}
            <div className="flex flex-col gap-3">
              <div className="max-w-[220px]">
                <label className={labelClass}>Duração de cada reserva (min)</label>
                <input
                  type="number" min={15} step={15} value={slotMinutes}
                  onChange={(e) => setSlotMinutes(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div className="flex gap-2.5 rounded-lg bg-primary-soft border border-border px-3 py-2.5 text-xs text-primary-soft-fg">
                <Info size={14} className="shrink-0 mt-0.5" />
                <p>
                  A <strong>duração</strong> é o tempo de cada reserva ({duration || '—'} min). O <strong>intervalo</strong> de
                  cada faixa é de quanto em quanto tempo os horários são oferecidos no agendamento — de 20 em 20, 30 em 30,
                  60 em 60 min… Ex.: intervalo de 30 min mostra 18:00, 18:30, 19:00. Reservar além da duração cobra o
                  adicional proporcional ao valor da faixa.
                </p>
              </div>
            </div>

            {/* Faixas */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-sm font-semibold text-fg">Faixas{perCourt && court ? ` — ${court.name}` : ''}</p>
                <button
                  type="button"
                  onClick={() => setBands(DEFAULT_BANDS.map((b) => ({ ...b })))}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-muted hover:text-link"
                >
                  <RotateCcw size={13} /> Restaurar faixas padrão
                </button>
              </div>

              {!configured && (
                <p className="text-xs rounded-lg bg-tone-amber-bg text-tone-amber-fg px-3 py-2">
                  Ainda usando os turnos antigos da arena. As faixas abaixo repetem os horários e valores de hoje — confira e salve para passar a usá-las.
                </p>
              )}

              {loadingBands ? (
                <div className="flex justify-center py-8"><Spinner className="text-link" /></div>
              ) : (
                bands.map((b, i) => {
                  const bandPrice = Number(b.price)
                  const hasPrice = b.price.trim() !== '' && !isNaN(bandPrice)
                  const step = Number(b.intervalMinutes) || duration
                  return (
                    <div key={i} className={cn('rounded-xl border border-border p-4 flex flex-col gap-3', !b.active && 'opacity-60')}>
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text" maxLength={40} value={b.name} placeholder="Nome da faixa"
                          onChange={(e) => setBandField(i, 'name', e.target.value)}
                          className="text-sm font-semibold text-fg bg-transparent border-b border-transparent hover:border-fg-muted focus:border-primary-500 outline-none px-0.5 py-0.5 flex-1 min-w-0"
                        />
                        <div className="flex items-center gap-3 shrink-0">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input type="checkbox" checked={b.active} onChange={(e) => setBandField(i, 'active', e.target.checked)} className="w-4 h-4 rounded accent-orange-500" />
                            <span className="text-xs text-fg-muted">Ativa</span>
                          </label>
                          <button
                            type="button" title="Excluir faixa"
                            onClick={() => setBands((prev) => prev.filter((_, idx) => idx !== i))}
                            className="text-fg-muted hover:text-tone-red-fg transition-colors"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                        <div>
                          <label className={labelClass}>Início</label>
                          <input type="time" value={b.startTime} onChange={(e) => setBandField(i, 'startTime', e.target.value)} className={inputClass} />
                        </div>
                        <div>
                          <label className={labelClass}>Fim</label>
                          <input type="time" value={b.endTime} onChange={(e) => setBandField(i, 'endTime', e.target.value)} className={inputClass} />
                        </div>
                        <div>
                          <label className={labelClass}>{b.rotating ? 'Valor por pessoa *' : `Valor (${duration || '—'} min) *`}</label>
                          <MoneyInput
                            bare optional placeholder="R$ 0,00"
                            value={b.price} onValueChange={(v) => setBandField(i, 'price', v === null ? '' : String(v))}
                            className={cn(inputClass, !hasPrice && 'border-tone-amber-fg/50')}
                          />
                        </div>
                        {b.rotating ? (
                          <div>
                            <label className={labelClass} title="Quantas pessoas podem se inscrever na sessão; vazio = sem limite">Limite de vagas</label>
                            <input
                              type="number" min={1} step={1} placeholder="Sem limite"
                              value={b.capacity} onChange={(e) => setBandField(i, 'capacity', e.target.value)} className={inputClass}
                            />
                          </div>
                        ) : (
                          <div>
                            <label className={labelClass} title="De quanto em quanto tempo os horários são oferecidos nesta faixa">Intervalo (min)</label>
                            <input
                              type="number" min={5} step={5} placeholder={duration ? String(duration) : '—'}
                              value={b.intervalMinutes} onChange={(e) => setBandField(i, 'intervalMinutes', e.target.value)} className={inputClass}
                            />
                          </div>
                        )}
                        <div>
                          <label className={labelClass} title="Folga entre uma reserva e a próxima (limpeza/troca)">Limpeza (min)</label>
                          <input
                            type="number" min={0} max={120} step={5}
                            value={b.cleanupMinutes} onChange={(e) => setBandField(i, 'cleanupMinutes', e.target.value)} className={inputClass}
                          />
                        </div>
                      </div>

                      {!b.rotating && <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className={labelClass}>Promoção: {SHIFT_PROMO_SLOT_COUNT} horários por</label>
                          <MoneyInput
                            bare optional placeholder="Sem promoção"
                            value={b.promoPrice} onValueChange={(v) => setBandField(i, 'promoPrice', v === null ? '' : String(v))} className={inputClass}
                          />
                        </div>
                        {b.promoPrice.trim() !== '' && (
                          <div>
                            <label className={labelClass}>Nome da promoção</label>
                            <input
                              type="text" maxLength={60} placeholder="Ex.: A noite ganha os dois horários"
                              value={b.promoLabel} onChange={(e) => setBandField(i, 'promoLabel', e.target.value)} className={inputClass}
                            />
                          </div>
                        )}
                      </div>}

                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-4 flex-wrap">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input type="checkbox" checked={b.premium} onChange={(e) => setBandField(i, 'premium', e.target.checked)} className="w-4 h-4 rounded accent-amber-500" />
                            <span className="text-sm font-medium text-fg-muted flex items-center gap-1">
                              <Flame size={14} className="text-tone-amber-fg" /> Horário mais desejado
                            </span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer" title="A faixa inteira vira uma sessão em que várias pessoas se inscrevem, cada uma pagando o valor por pessoa">
                            <input type="checkbox" checked={b.rotating} onChange={(e) => setBandField(i, 'rotating', e.target.checked)} className="w-4 h-4 rounded accent-orange-500" />
                            <span className="text-sm font-medium text-fg-muted flex items-center gap-1">
                              <Users size={14} /> Rotativo
                            </span>
                          </label>
                        </div>
                        <span className="text-xs text-fg-muted">
                          {b.rotating ? (
                            <>Uma sessão de {b.startTime} às {b.endTime}{hasPrice && <> · {formatCurrency(bandPrice)} por pessoa</>}</>
                          ) : (
                            <>
                              Horários de {step || '—'} em {step || '—'} min
                              {hasPrice && duration > 0 && step > 0 && step !== duration && (
                                <> · adicional de {step} min = {formatCurrency((bandPrice * step) / duration)}</>
                              )}
                            </>
                          )}
                        </span>
                      </div>
                    </div>
                  )
                })
              )}

              <button
                type="button" onClick={addBand}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-border py-2.5 text-sm font-medium text-fg-muted hover:text-link hover:border-primary-500/40 transition-colors"
              >
                <Plus size={15} /> Adicionar faixa
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap border-t border-border pt-4">
              <div>
                {perCourt && (
                  <Button variant="secondary" size="sm" onClick={() => setCopyOpen(true)} disabled={saving || courts.length < 2}>
                    <Copy size={14} /> Copiar faixas para todas as quadras
                  </Button>
                )}
              </div>
              <Button onClick={save} loading={saving} disabled={!dirty || saving}>
                {dirty ? (perCourt ? 'Salvar horários' : 'Salvar para todas as quadras') : 'Salvo'}
              </Button>
            </div>
          </div>
        </>
      )}

      <ConfirmDialog
        open={copyOpen}
        onClose={() => setCopyOpen(false)}
        onConfirm={copyToAll}
        title="Copiar faixas para todas as quadras"
        message={`As faixas de ${court?.name ?? 'esta quadra'} vão substituir as faixas de todas as outras quadras. A duração de cada quadra não muda.`}
        confirmLabel="Copiar"
        loading={copying}
      />
    </div>
  )
}

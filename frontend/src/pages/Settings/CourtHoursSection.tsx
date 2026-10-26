import { useState, useEffect, useCallback } from 'react'
import toast from 'react-hot-toast'
import { Clock3, Flame, Plus, Trash2, Copy, RotateCcw, Info } from 'lucide-react'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import * as settingsApi from '../../api/settings.api'
import * as courtsApi from '../../api/courts.api'
import type { CourtBand, CourtBandInput } from '../../api/settings.api'
import type { Court } from '../../types/court'
import { SHIFT_PROMO_SLOT_COUNT } from '../../utils/shifts'
import { formatCurrency } from '../../utils/format'
import { errMsg } from '../../utils/apiError'
import { cn } from '../../utils/cn'

// Configurações → Horários: tudo de horário e preço de cada quadra numa tela
// só — o padrão da quadra (duração + valor) e as faixas (Manhã, Tarde,
// Horário nobre, Noite…), cada uma com horário, intervalo, valor, promoção e
// tempo de limpeza próprios. Ver CourtBand em backend/prisma/schema.prisma.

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
}

interface CourtDraft {
  slotMinutes: string
  pricePerSlot: string
}

// Espelha DEFAULT_COURT_BANDS do backend (court-band.service.ts).
const DEFAULT_BANDS: BandDraft[] = [
  { name: 'Manhã', startTime: '06:00', endTime: '12:00', premium: false },
  { name: 'Tarde', startTime: '12:00', endTime: '18:00', premium: false },
  { name: 'Horário nobre', startTime: '18:00', endTime: '21:00', premium: true },
  { name: 'Noite', startTime: '21:00', endTime: '00:00', premium: false },
].map((b) => ({ ...b, active: true, price: '', promoPrice: '', promoLabel: '', intervalMinutes: '', cleanupMinutes: '0' }))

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
    price: num(d.price),
    promoPrice: num(d.promoPrice),
    promoLabel: d.promoPrice.trim() === '' ? null : d.promoLabel.trim() || null,
    intervalMinutes: num(d.intervalMinutes),
    cleanupMinutes: Number(d.cleanupMinutes || 0),
  }
}

export function CourtHoursSection() {
  const [courts, setCourts] = useState<Court[]>([])
  const [courtId, setCourtId] = useState<string | null>(null)
  const [loadingCourts, setLoadingCourts] = useState(true)
  const [loadingBands, setLoadingBands] = useState(false)
  const [configured, setConfigured] = useState(true)
  const [bands, setBands] = useState<BandDraft[]>([])
  const [savedBands, setSavedBands] = useState<string>('[]')
  const [courtDraft, setCourtDraft] = useState<CourtDraft>({ slotMinutes: '60', pricePerSlot: '0' })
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

  const loadBands = useCallback(async (id: string) => {
    setLoadingBands(true)
    try {
      const view = await settingsApi.getCourtBands(id)
      const drafts = view.bands.map(toDraft)
      setBands(drafts)
      setConfigured(view.configured)
      setSavedBands(view.configured ? JSON.stringify(drafts) : '')
    } catch {
      toast.error('Erro ao carregar as faixas da quadra')
    } finally {
      setLoadingBands(false)
    }
  }, [])

  useEffect(() => {
    if (!court) return
    setCourtDraft({ slotMinutes: String(court.slotMinutes), pricePerSlot: String(Number(court.pricePerSlot)) })
    loadBands(court.id)
  }, [court, loadBands])

  const courtDirty = !!court && (
    Number(courtDraft.slotMinutes) !== court.slotMinutes || Number(courtDraft.pricePerSlot) !== Number(court.pricePerSlot)
  )
  // Sugestão (quadra ainda sem faixas salvas) conta como alteração pendente.
  const bandsDirty = JSON.stringify(bands) !== savedBands
  const dirty = courtDirty || bandsDirty

  const duration = Number(courtDraft.slotMinutes) || 0
  const basePrice = Number(courtDraft.pricePerSlot) || 0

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
    if (!court) return false
    const minutes = Number(courtDraft.slotMinutes)
    const price = Number(courtDraft.pricePerSlot)
    if (!minutes || minutes <= 0 || !Number.isInteger(minutes)) { toast.error('Duração inválida (minutos inteiros)'); return false }
    if (isNaN(price) || price < 0) { toast.error('Valor padrão inválido'); return false }
    if (bands.some((b) => !b.name.trim())) { toast.error('Dê um nome para todas as faixas'); return false }
    setSaving(true)
    try {
      if (courtDirty) {
        await courtsApi.updateCourt(court.id, { slotMinutes: minutes, pricePerSlot: price })
      }
      const view = await settingsApi.setCourtBands(court.id, bands.map(toInput))
      const drafts = view.bands.map(toDraft)
      setBands(drafts)
      setConfigured(view.configured)
      setSavedBands(JSON.stringify(drafts))
      if (courtDirty) await loadCourts()
      toast.success(`Horários de ${court.name} salvos`)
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

  return (
    <div className="max-w-3xl bg-surface border border-border rounded-xl shadow-card overflow-hidden">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-border">
        <div className="w-9 h-9 bg-orange-500 rounded-xl flex items-center justify-center shrink-0">
          <Clock3 size={18} className="text-white" />
        </div>
        <div>
          <p className="text-base font-bold italic text-fg">Horários por quadra</p>
          <p className="text-xs text-fg-muted">Duração, valor e faixas de horário de cada quadra.</p>
        </div>
      </div>

      {loadingCourts ? (
        <div className="flex justify-center py-12"><Spinner size="lg" className="text-link" /></div>
      ) : courts.length === 0 ? (
        <p className="text-sm text-fg-muted text-center py-10">Nenhuma quadra ativa cadastrada ainda.</p>
      ) : (
        <>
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

          {court && (
            <div className="px-6 py-5 flex flex-col gap-5">
              {/* Padrão da quadra */}
              <div className="flex flex-col gap-3">
                <p className="text-sm font-semibold text-fg">Padrão da quadra</p>
                <div className="grid grid-cols-2 gap-3 max-w-md">
                  <div>
                    <label className={labelClass}>Duração do serviço (min)</label>
                    <input
                      type="number" min={15} step={15} value={courtDraft.slotMinutes}
                      onChange={(e) => setCourtDraft((d) => ({ ...d, slotMinutes: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Valor padrão (R$)</label>
                    <input
                      type="number" min={0} step={0.01} value={courtDraft.pricePerSlot}
                      onChange={(e) => setCourtDraft((d) => ({ ...d, pricePerSlot: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                </div>
                <div className="flex gap-2.5 rounded-lg bg-primary-soft border border-border px-3 py-2.5 text-xs text-primary-soft-fg">
                  <Info size={14} className="shrink-0 mt-0.5" />
                  <p>
                    A <strong>duração</strong> é o tempo de uma reserva ({duration || '—'} min por {formatCurrency(basePrice)}).
                    O <strong>intervalo</strong> de cada faixa não é a duração: ele define de quanto em quanto tempo os horários
                    começam e o tamanho do adicional. Ex.: intervalo de 30 min → horários às 18:00, 18:30… e
                    {' '}+30 min = {formatCurrency(duration > 0 ? (basePrice * 30) / duration : 0)} (proporcional ao valor).
                  </p>
                </div>
              </div>

              {/* Faixas */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="text-sm font-semibold text-fg">Faixas de horário</p>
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
                    Esta quadra ainda usa os turnos gerais da arena. As faixas abaixo repetem os valores de hoje — salve para que esta quadra passe a ter faixas próprias.
                  </p>
                )}

                {loadingBands ? (
                  <div className="flex justify-center py-8"><Spinner className="text-link" /></div>
                ) : (
                  bands.map((b, i) => {
                    const bandPrice = b.price.trim() === '' ? basePrice : Number(b.price) || 0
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
                            <label className={labelClass} title="De quanto em quanto tempo os horários começam nesta faixa e o tamanho do adicional">Intervalo (min)</label>
                            <input
                              type="number" min={5} step={5} placeholder={duration ? String(duration) : '—'}
                              value={b.intervalMinutes} onChange={(e) => setBandField(i, 'intervalMinutes', e.target.value)} className={inputClass}
                            />
                          </div>
                          <div>
                            <label className={labelClass}>Valor (R$)</label>
                            <input
                              type="number" min={0} step={0.01} placeholder={`Padrão ${formatCurrency(basePrice)}`}
                              value={b.price} onChange={(e) => setBandField(i, 'price', e.target.value)} className={inputClass}
                            />
                          </div>
                          <div>
                            <label className={labelClass} title="Folga entre uma reserva e a próxima (limpeza/troca)">Limpeza (min)</label>
                            <input
                              type="number" min={0} max={120} step={5}
                              value={b.cleanupMinutes} onChange={(e) => setBandField(i, 'cleanupMinutes', e.target.value)} className={inputClass}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className={labelClass}>Promoção: {SHIFT_PROMO_SLOT_COUNT} horários por (R$)</label>
                            <input
                              type="number" min={0} step={0.01} placeholder="Sem promoção"
                              value={b.promoPrice} onChange={(e) => setBandField(i, 'promoPrice', e.target.value)} className={inputClass}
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
                        </div>

                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input type="checkbox" checked={b.premium} onChange={(e) => setBandField(i, 'premium', e.target.checked)} className="w-4 h-4 rounded accent-amber-500" />
                            <span className="text-sm font-medium text-fg-muted flex items-center gap-1">
                              <Flame size={14} className="text-tone-amber-fg" /> Horário mais desejado
                            </span>
                          </label>
                          {duration > 0 && (
                            <span className="text-xs text-fg-muted">
                              {duration} min = {formatCurrency(bandPrice)} · adicional de {step} min = {formatCurrency((bandPrice * step) / duration)}
                            </span>
                          )}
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
                <Button variant="secondary" size="sm" onClick={() => setCopyOpen(true)} disabled={saving || courts.length < 2}>
                  <Copy size={14} /> Copiar faixas para todas as quadras
                </Button>
                <Button onClick={save} loading={saving} disabled={!dirty || saving}>
                  {dirty ? 'Salvar horários' : 'Salvo'}
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={copyOpen}
        onClose={() => setCopyOpen(false)}
        onConfirm={copyToAll}
        title="Copiar faixas para todas as quadras"
        message={`As faixas de ${court?.name ?? 'esta quadra'} vão substituir as faixas de todas as outras quadras. A duração e o valor padrão de cada quadra não mudam.`}
        confirmLabel="Copiar"
        loading={copying}
      />
    </div>
  )
}

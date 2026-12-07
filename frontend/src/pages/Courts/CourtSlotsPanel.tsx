import { useState, useEffect, useRef } from 'react'
import { ChevronDown, ChevronUp, X, Phone, User, Flame, Tag } from 'lucide-react'
import { Spinner } from '../../components/ui/Spinner'
import { DatePicker } from '../../components/ui/DatePicker'
import { Button } from '../../components/ui/Button'
import type { Court, AvailabilitySlot, SlotBookingInfo } from '../../types/court'
import * as courtsApi from '../../api/courts.api'
import { toInputDate, isSlotPast, timesOverlap } from '../../utils/date'
import { formatCurrency, formatDuration, displayPhone } from '../../utils/format'
import { groupSlotsByShift, effectivePriceOf } from '../../utils/shifts'

/** Largura do popup de detalhes do horário (px) — usada no estilo e no cálculo de posição. */
const POPUP_WIDTH = 240
/** Margem mínima entre o popup e as bordas da tela (px). */
const POPUP_MARGIN = 8

interface CourtSlotsPanelProps {
  court: Court
  onBookSlots?: (court: Court, date: string, slots: AvailabilitySlot[]) => void
  refreshKey?: number
}

export function CourtSlotsPanel({ court, onBookSlots, refreshKey }: CourtSlotsPanelProps) {
  const [open, setOpen] = useState(true)
  const [date, setDate] = useState(toInputDate(new Date()))
  const [slots, setSlots] = useState<AvailabilitySlot[]>([])
  const [selectedTimes, setSelectedTimes] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [quickLoading, setQuickLoading] = useState(false)
  const [closed, setClosed] = useState(false)

  const [quickAvailable, setQuickAvailable] = useState<number | null>(null)
  const [quickTotal, setQuickTotal] = useState<number | null>(null)

  const [popup, setPopup] = useState<{ booking: SlotBookingInfo; slot: AvailabilitySlot } | null>(null)
  const [popupStyle, setPopupStyle] = useState<React.CSSProperties>({})
  const popupRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!popup) return
    function handler(e: MouseEvent) {
      if (popupRef.current && !popupRef.current.contains(e.target as Node)) {
        setPopup(null)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [popup])

  // Quick badge only fetched separately when the panel starts collapsed.
  // When open (default), counts are derived from the loaded slots — avoids a
  // duplicate availability request per court card.
  useEffect(() => {
    if (open) return
    const today = toInputDate(new Date())
    setQuickLoading(true)
    courtsApi
      .getCourtAvailability(court.id, today)
      .then((av) => {
        if (!av.available) {
          setQuickAvailable(0)
          setQuickTotal(0)
        } else {
          const s = (av.slots ?? []).filter((sl) => !isSlotPast(today, sl.startTime))
          setQuickAvailable(s.filter((sl) => sl.available).length)
          setQuickTotal(s.length)
        }
      })
      .catch(() => {})
      .finally(() => setQuickLoading(false))
  }, [open, court.id, refreshKey])

  useEffect(() => {
    if (!open || !date) return
    loadSlots()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, date, refreshKey])

  async function loadSlots() {
    setLoading(true)
    setClosed(false)
    setPopup(null)
    setSelectedTimes([])
    try {
      const av = await courtsApi.getCourtAvailability(court.id, date)
      if (!av.available) {
        setClosed(true)
        setSlots([])
        setQuickAvailable(0)
        setQuickTotal(0)
      } else {
        const s = av.slots ?? []
        setSlots(s)
        // Keep the collapsed badge in sync without a second request
        if (date === toInputDate(new Date())) {
          const visible = s.filter((sl) => !isSlotPast(date, sl.startTime))
          setQuickAvailable(visible.filter((sl) => sl.available).length)
          setQuickTotal(visible.length)
        }
      }
    } catch {
      setSlots([])
    } finally {
      setLoading(false)
    }
  }

  // Horários cujo início já passou não fazem sentido pra selecionar — somem
  // da lista em vez de aparecer desabilitados (mesma regra do link público).
  const visibleSlots = slots.filter((s) => !isSlotPast(date, s.startTime))
  const chosenSlots = visibleSlots.filter((s) => selectedTimes.includes(s.startTime))

  function handleSlotClick(slot: AvailabilitySlot, coveredBySelection: boolean, e: React.MouseEvent<HTMLButtonElement>) {
    if (slot.available) {
      // Um horário já escolhido cobre sua duração inteira (ex.: 10:30
      // selecionado cobre até 11:30) — outro horário dentro dessa janela não
      // pode ser marcado junto (mesma regra do link público).
      if (coveredBySelection) return
      setSelectedTimes((prev) =>
        prev.includes(slot.startTime) ? prev.filter((t) => t !== slot.startTime) : [...prev, slot.startTime],
      )
      return
    }
    if (!slot.booking) return
    e.stopPropagation()
    const rect = e.currentTarget.getBoundingClientRect()
    setPopupStyle({
      position: 'fixed',
      top: rect.bottom + 6,
      width: POPUP_WIDTH,
      // Limita também pela direita pra não sair da tela no celular. clientWidth
      // exclui a barra de rolagem vertical (innerWidth a inclui).
      left: Math.max(
        POPUP_MARGIN,
        Math.min(
          rect.left + rect.width / 2 - POPUP_WIDTH / 2,
          document.documentElement.clientWidth - POPUP_WIDTH - POPUP_MARGIN,
        ),
      ),
      zIndex: 9999,
    })
    setPopup({ booking: slot.booking, slot })
  }

  function handleAgendar() {
    const chosen = chosenSlots
    if (chosen.length === 0) return
    onBookSlots?.(court, date, chosen)
  }

  const available = visibleSlots.filter((s) => s.available).length
  const total = visibleSlots.length
  const selectionCount = chosenSlots.length
  // Total da seleção — cada horário, com a promoção do turno quando a
  // seleção reúne 2+ horários dele.
  const selectedTotal = chosenSlots.reduce((sum, s) => sum + effectivePriceOf(s, chosenSlots), 0)

  const quickBadge = () => {
    if (quickLoading) return <Spinner size="sm" className="text-fg-muted" />
    if (quickAvailable === null || quickTotal === null) return null
    if (quickTotal === 0) return <span className="text-xs text-fg-muted">Fechada hoje</span>
    if (quickAvailable === 0)
      return <span className="text-xs font-semibold text-tone-red-fg">Lotada hoje</span>
    return (
      <span className="text-xs font-semibold text-tone-green-fg">
        {quickAvailable}/{quickTotal} livres hoje
      </span>
    )
  }

  return (
    <div className="border-t border-border pt-3">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between text-sm text-fg-muted hover:text-fg transition-colors"
      >
        <span className="font-medium">Horários disponíveis</span>
        <div className="flex items-center gap-2">
          {!open && quickBadge()}
          {open && !loading && !closed && total > 0 && (
            <span className={`text-xs font-semibold ${available > 0 ? 'text-tone-green-fg' : 'text-tone-red-fg'}`}>
              {available}/{total} livres
            </span>
          )}
          {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </div>
      </button>

      {open && (
        <div className="mt-3 flex flex-col gap-3">
          <div className="flex gap-2">
            <DatePicker
              aria-label="Data dos horários"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              min={toInputDate(new Date())}
              className="flex-1 text-xs py-1.5"
            />
          </div>

          <p className="text-xs text-fg-muted">
            {court.slotMinutes} min por slot · {formatCurrency(Number(court.pricePerSlot))} / slot
          </p>
          {court.slotInterval != null && court.slotInterval < court.slotMinutes && (
            <p className="text-[11px] text-fg-muted -mt-2">
              Cada horário reserva {formatDuration(court.slotMinutes)} de uso.
            </p>
          )}

          {loading ? (
            <div className="flex justify-center py-4">
              <Spinner size="sm" className="text-primary-500" />
            </div>
          ) : closed ? (
            <p className="text-xs text-center text-fg-muted py-3 bg-surface-hover rounded-lg">
              Quadra fechada neste dia
            </p>
          ) : visibleSlots.length === 0 ? (
            <p className="text-xs text-center text-fg-muted py-3 bg-surface-hover rounded-lg">
              Nenhum horário configurado
            </p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {groupSlotsByShift(visibleSlots).map((group) => (
                <div key={group.key} className="flex flex-col gap-1.5">
                  {group.key !== 'OUTROS' || visibleSlots.some((s) => s.shiftKey) ? (
                    <p className="text-[10px] font-semibold text-fg-muted uppercase tracking-wide">{group.label}</p>
                  ) : null}
                  {/* auto-fill: acompanha a largura do card (1, 2 ou 3 quadras por linha) */}
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(92px,1fr))] gap-1.5">
                    {group.slots.map((slot) => {
                      const isRented = !slot.available && !!slot.rental
                      const isSelected = slot.available && selectedTimes.includes(slot.startTime)
                      // Um horário já escolhido cobre sua duração inteira — outro
                      // horário dentro dessa janela fica bloqueado pra seleção,
                      // mesmo que o servidor ainda não tenha essa reserva confirmada.
                      const coveringSlot = slot.available && !isSelected
                        ? chosenSlots.find((s) => timesOverlap(slot.startTime, slot.endTime, s.startTime, s.endTime))
                        : undefined
                      const coveredBySelection = !!coveringSlot
                      const displayPrice = isSelected ? effectivePriceOf(slot, chosenSlots) : Number(slot.price)
                      const showsShiftPromo = isSelected && displayPrice < Number(slot.price)
                      return (
                        <button
                          key={slot.startTime}
                          type="button"
                          onClick={(e) => handleSlotClick(slot, coveredBySelection, e)}
                          disabled={coveredBySelection}
                          title={
                            coveringSlot
                              ? `Coberto pelo horário selecionado (${coveringSlot.startTime} às ${coveringSlot.endTime})`
                              : isRented
                                ? `Alugado: ${slot.rental?.clientName}`
                                : slot.premium || slot.promo
                                  ? [slot.premium ? (slot.periodLabel ?? 'Horário mais desejado') : null, slot.promo ? (slot.promoLabel ?? 'Promoção') : null]
                                      .filter(Boolean).join(' · ')
                                  : undefined
                          }
                          className={`rounded-lg px-2 py-1.5 text-center text-xs font-medium transition-colors ${
                            isSelected
                              ? 'bg-primary-500 text-white border border-primary-500 shadow-sm'
                              : coveredBySelection
                                ? 'bg-primary-soft/60 text-primary-500 border border-primary-500/40 cursor-not-allowed opacity-70'
                                : slot.available
                                  ? slot.premium
                                    ? 'bg-tone-amber-bg text-tone-amber-fg border-2 border-tone-amber-solid cursor-pointer hover:brightness-95'
                                    : slot.promo
                                      ? 'bg-tone-green-bg text-tone-green-fg border-2 border-tone-green-solid cursor-pointer hover:bg-tone-green-bg'
                                      : 'bg-tone-green-bg text-tone-green-fg border border-border cursor-pointer hover:bg-primary-soft hover:border-primary-500/60 hover:text-primary-soft-fg'
                                  : isRented
                                    ? 'bg-tone-sky-bg text-tone-sky-fg border border-border cursor-default'
                                    : 'bg-tone-red-bg text-tone-red-fg border border-border cursor-pointer hover:bg-tone-red-bg line-through'
                          }`}
                        >
                          <span className="flex items-center justify-center gap-1 text-[11px] whitespace-nowrap">
                            {slot.premium && <Flame size={10} className={`shrink-0 ${isSelected ? 'text-white' : 'text-tone-amber-fg'}`} />}
                            {(slot.promo || showsShiftPromo) && <Tag size={10} className={`shrink-0 ${isSelected ? 'text-white' : 'text-tone-green-fg'}`} />}
                            {slot.startTime}
                          </span>
                          {coveringSlot ? (
                            <span className="block text-[9px] leading-tight text-primary-500 whitespace-nowrap">
                              {coveringSlot.startTime}-{coveringSlot.endTime} sel.
                            </span>
                          ) : slot.available && displayPrice > 0 && (
                            <span className="block text-[10px] leading-tight">
                              {(slot.promo || showsShiftPromo) && (
                                <span className={`line-through mr-1 ${isSelected ? 'text-white/70' : 'text-fg-muted'}`}>
                                  {formatCurrency(Number(slot.basePrice))}
                                </span>
                              )}
                              <span className={(slot.promo || showsShiftPromo) && !isSelected ? 'font-semibold text-tone-green-fg' : ''}>
                                {formatCurrency(displayPrice)}
                              </span>
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {selectionCount > 0 && (
            <div className="flex flex-col gap-2">
              {selectedTotal > 0 && (
                <p className="text-xs text-center text-fg-muted">
                  Total selecionado:{' '}
                  <span className="font-semibold text-fg">{formatCurrency(selectedTotal)}</span>
                </p>
              )}
              <div className="flex items-center gap-2">
                <Button type="button" variant="secondary" size="sm" className="flex-1" onClick={() => setSelectedTimes([])}>
                  Limpar
                </Button>
                <Button type="button" variant="primary" size="sm" className="flex-1" onClick={handleAgendar}>
                  Agendar {selectionCount > 1 ? `(${selectionCount})` : ''}
                </Button>
              </div>
            </div>
          )}

          <p className="text-[11px] text-fg-muted text-center">
            {visibleSlots.some((s) => s.available) ? 'Verde: disponível · ' : ''}
            {visibleSlots.some((s) => !s.available && !s.rental && s.booking) ? 'Vermelho: agendado · ' : ''}
            {visibleSlots.some((s) => !s.available && !!s.rental) ? 'Azul: alugado · ' : ''}
            {visibleSlots.some((s) => s.premium) ? 'Dourado: horário mais desejado · ' : ''}
            {visibleSlots.some((s) => s.promo) ? <><Tag size={9} className="inline -mt-0.5" /> Promoção</> : ''}
          </p>
        </div>
      )}

      {popup && (
        <div
          ref={popupRef}
          style={popupStyle}
          className="bg-surface rounded-xl border border-border shadow-xl p-4 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-fg-muted uppercase tracking-wider">
              {popup.slot.startTime} – {popup.slot.endTime}
            </p>
            <button
              onClick={() => setPopup(null)}
              className="p-0.5 text-fg-muted hover:text-fg-muted transition-colors"
            >
              <X size={14} />
            </button>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-primary-soft flex items-center justify-center shrink-0">
                <User size={13} className="text-primary-500" />
              </div>
              <p className="text-sm font-semibold text-fg truncate">{popup.booking.customerName}</p>
            </div>

            <a
              href={`tel:${popup.booking.customerPhone}`}
              className="flex items-center gap-2 text-sm text-primary-soft-fg hover:text-primary-soft-fg font-medium transition-colors"
              onClick={(e) => e.stopPropagation()}
            >
              <Phone size={13} />
              {displayPhone(popup.booking.customerPhone)}
            </a>
          </div>
        </div>
      )}
    </div>
  )
}

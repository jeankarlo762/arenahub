import { useState, useEffect, useRef } from 'react'
import { ChevronDown, ChevronUp, X, Phone, User, Flame, Tag } from 'lucide-react'
import { Spinner } from '../../components/ui/Spinner'
import { DatePicker } from '../../components/ui/DatePicker'
import { Button } from '../../components/ui/Button'
import type { Court, AvailabilitySlot, AvailabilityPackage, SlotBookingInfo } from '../../types/court'
import * as courtsApi from '../../api/courts.api'
import { toInputDate, isSlotPast, timesOverlap } from '../../utils/date'
import { formatCurrency, formatDuration } from '../../utils/format'
import { groupSlotsByShift, effectivePriceOf } from '../../utils/shifts'

interface CourtSlotsPanelProps {
  court: Court
  onBookSlots?: (court: Court, date: string, slots: AvailabilitySlot[], packageIds?: string[]) => void
  refreshKey?: number
}

export function CourtSlotsPanel({ court, onBookSlots, refreshKey }: CourtSlotsPanelProps) {
  const [open, setOpen] = useState(true)
  const [date, setDate] = useState(toInputDate(new Date()))
  const [slots, setSlots] = useState<AvailabilitySlot[]>([])
  const [packages, setPackages] = useState<AvailabilityPackage[]>([])
  const [selectedTimes, setSelectedTimes] = useState<string[]>([])
  // Individual: cada horário com seu próprio preço. Faixa promocional: um
  // pacote fechado (intervalo inteiro + preço fixo). Um exclui o outro.
  const [mode, setMode] = useState<'package' | 'individual'>('individual')
  const [selectedPackageIds, setSelectedPackageIds] = useState<string[]>([])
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
    setSelectedPackageIds([])
    try {
      const av = await courtsApi.getCourtAvailability(court.id, date)
      if (!av.available) {
        setClosed(true)
        setSlots([])
        setPackages([])
        setQuickAvailable(0)
        setQuickTotal(0)
      } else {
        const s = av.slots ?? []
        const loadedPackages = av.packages ?? []
        setSlots(s)
        setPackages(loadedPackages)
        // Faixa promocional é a aba padrão quando a quadra/data tem alguma —
        // senão cai em Individual, que sempre tem conteúdo.
        setMode(loadedPackages.some((p) => p.available) ? 'package' : 'individual')
        // Keep the collapsed badge in sync without a second request
        if (date === toInputDate(new Date())) {
          const visible = s.filter((sl) => !isSlotPast(date, sl.startTime))
          setQuickAvailable(visible.filter((sl) => sl.available).length)
          setQuickTotal(visible.length)
        }
      }
    } catch {
      setSlots([])
      setPackages([])
    } finally {
      setLoading(false)
    }
  }

  // Horários cujo início já passou não fazem sentido pra selecionar — somem
  // da lista em vez de aparecer desabilitados (mesma regra do link público).
  const visibleSlots = slots.filter((s) => !isSlotPast(date, s.startTime))
  const chosenSlots = visibleSlots.filter((s) => selectedTimes.includes(s.startTime))
  const chosenPackages = packages.filter((p) => selectedPackageIds.includes(p.id))

  function switchMode(next: 'package' | 'individual') {
    if (next === mode) return
    setMode(next)
    setSelectedTimes([])
    setSelectedPackageIds([])
  }

  function togglePackage(id: string) {
    setSelectedPackageIds((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id],
    )
  }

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
      left: Math.max(8, rect.left + rect.width / 2 - 120),
      zIndex: 9999,
    })
    setPopup({ booking: slot.booking, slot })
  }

  function handleAgendar() {
    if (mode === 'package') {
      if (chosenPackages.length === 0) return
      onBookSlots?.(court, date, [], chosenPackages.map((p) => p.id))
      return
    }
    const chosen = chosenSlots
    if (chosen.length === 0) return
    onBookSlots?.(court, date, chosen)
  }

  const available = visibleSlots.filter((s) => s.available).length
  const total = visibleSlots.length
  const selectionCount = mode === 'package' ? chosenPackages.length : chosenSlots.length
  // Total da seleção — individual (cada horário, com a promoção do turno
  // quando a seleção reúne 2+ horários dele) ou faixa (pacote fechado).
  const selectedTotal = mode === 'package'
    ? chosenPackages.reduce((sum, p) => sum + Number(p.price ?? 0), 0)
    : chosenSlots.reduce((sum, s) => sum + effectivePriceOf(s, chosenSlots), 0)

  const quickBadge = () => {
    if (quickLoading) return <Spinner size="sm" className="text-gray-400 dark:text-gray-500" />
    if (quickAvailable === null || quickTotal === null) return null
    if (quickTotal === 0) return <span className="text-xs text-gray-400 dark:text-gray-500">Fechada hoje</span>
    if (quickAvailable === 0)
      return <span className="text-xs font-semibold text-red-500 dark:text-red-400">Lotada hoje</span>
    return (
      <span className="text-xs font-semibold text-green-600 dark:text-green-400">
        {quickAvailable}/{quickTotal} livres hoje
      </span>
    )
  }

  return (
    <div className="border-t border-gray-100 dark:border-gray-800 pt-3">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 transition-colors"
      >
        <span className="font-medium">Horários disponíveis</span>
        <div className="flex items-center gap-2">
          {!open && quickBadge()}
          {open && !loading && !closed && total > 0 && (
            <span className={`text-xs font-semibold ${available > 0 ? 'text-green-600 dark:text-green-400' : 'text-red-500 dark:text-red-400'}`}>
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
              value={date}
              onChange={(e) => setDate(e.target.value)}
              min={toInputDate(new Date())}
              className="flex-1 text-xs py-1.5"
            />
          </div>

          <p className="text-xs text-gray-400 dark:text-gray-500">
            {court.slotMinutes} min por slot · {formatCurrency(Number(court.pricePerSlot))} / slot
          </p>
          {court.slotInterval != null && court.slotInterval < court.slotMinutes && (
            <p className="text-[11px] text-gray-400 dark:text-gray-500 -mt-2">
              Cada horário reserva {formatDuration(court.slotMinutes)} de uso.
            </p>
          )}

          {!loading && !closed && (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => switchMode('package')}
                className={`rounded-full py-1 text-[11px] font-semibold transition-colors ${
                  mode === 'package' ? 'bg-red-600 text-white' : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400'
                }`}
              >
                Faixa promocional
              </button>
              <button
                type="button"
                onClick={() => switchMode('individual')}
                className={`rounded-full py-1 text-[11px] font-semibold transition-colors ${
                  mode === 'individual' ? 'bg-red-600 text-white' : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400'
                }`}
              >
                Individual
              </button>
            </div>
          )}

          {loading ? (
            <div className="flex justify-center py-4">
              <Spinner size="sm" className="text-orange-500" />
            </div>
          ) : closed ? (
            <p className="text-xs text-center text-gray-400 dark:text-gray-500 py-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
              Quadra fechada neste dia
            </p>
          ) : mode === 'package' ? (
            packages.length === 0 ? (
              <p className="text-xs text-center text-gray-400 dark:text-gray-500 py-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
                Nenhuma faixa promocional disponível nesta data
              </p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {packages.map((pkg) => {
                  const isSelected = selectedPackageIds.includes(pkg.id)
                  const disabled = !pkg.available
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => !disabled && togglePackage(pkg.id)}
                      className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium transition-colors ${
                        disabled
                          ? 'bg-gray-100 dark:bg-gray-700 text-gray-300 dark:text-gray-600 border border-gray-200 dark:border-gray-700 cursor-not-allowed'
                          : isSelected
                            ? 'bg-orange-500 text-white border border-orange-500 shadow-sm'
                            : 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-700 cursor-pointer hover:bg-orange-50 dark:hover:bg-orange-900/20 hover:border-orange-400 hover:text-orange-700'
                      }`}
                    >
                      <span className="flex items-center gap-1 min-w-0">
                        {pkg.premium && <Flame size={10} className={`shrink-0 ${isSelected ? 'text-white' : 'text-amber-500'}`} />}
                        <span className="truncate">{pkg.label ?? `${pkg.startTime} - ${pkg.endTime}`}</span>
                        {disabled && <span className="text-[10px] shrink-0">(indisponível)</span>}
                      </span>
                      {Number(pkg.price) > 0 && <span className="shrink-0">{formatCurrency(Number(pkg.price))}</span>}
                    </button>
                  )
                })}
              </div>
            )
          ) : visibleSlots.length === 0 ? (
            <p className="text-xs text-center text-gray-400 dark:text-gray-500 py-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
              Nenhum horário configurado
            </p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {groupSlotsByShift(visibleSlots).map((group) => (
                <div key={group.key} className="flex flex-col gap-1.5">
                  {group.key !== 'OUTROS' || visibleSlots.some((s) => s.shiftKey) ? (
                    <p className="text-[10px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wide">{group.label}</p>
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
                              ? 'bg-orange-500 text-white border border-orange-500 shadow-sm'
                              : coveredBySelection
                                ? 'bg-orange-50/60 dark:bg-orange-900/10 text-orange-400 dark:text-orange-500/70 border border-orange-200 dark:border-orange-800/60 cursor-not-allowed opacity-70'
                                : slot.available
                                  ? slot.premium
                                    ? 'bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-300 border-2 border-amber-400 dark:border-amber-600 cursor-pointer hover:bg-amber-100 dark:hover:bg-amber-900/40'
                                    : slot.promo
                                      ? 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 border-2 border-green-400 dark:border-green-600 cursor-pointer hover:bg-green-100 dark:hover:bg-green-900/40'
                                      : 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-700 cursor-pointer hover:bg-orange-50 dark:hover:bg-orange-900/20 hover:border-orange-400 hover:text-orange-700'
                                  : isRented
                                    ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-700 cursor-default'
                                    : 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-700 cursor-pointer hover:bg-red-100 dark:hover:bg-red-900/40 line-through'
                          }`}
                        >
                          <span className="flex items-center justify-center gap-1 text-[11px] whitespace-nowrap">
                            {slot.premium && <Flame size={10} className={`shrink-0 ${isSelected ? 'text-white' : 'text-amber-500'}`} />}
                            {(slot.promo || showsShiftPromo) && <Tag size={10} className={`shrink-0 ${isSelected ? 'text-white' : 'text-green-600 dark:text-green-400'}`} />}
                            {slot.startTime}
                          </span>
                          {coveringSlot ? (
                            <span className="block text-[9px] leading-tight text-orange-500 dark:text-orange-400/80 whitespace-nowrap">
                              {coveringSlot.startTime}-{coveringSlot.endTime} sel.
                            </span>
                          ) : slot.available && displayPrice > 0 && (
                            <span className="block text-[10px] leading-tight">
                              {(slot.promo || showsShiftPromo) && (
                                <span className={`line-through mr-1 ${isSelected ? 'text-white/70' : 'text-gray-400'}`}>
                                  {formatCurrency(Number(slot.basePrice))}
                                </span>
                              )}
                              <span className={(slot.promo || showsShiftPromo) && !isSelected ? 'font-semibold text-green-600 dark:text-green-400' : ''}>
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
                <p className="text-xs text-center text-gray-500 dark:text-gray-400">
                  Total selecionado:{' '}
                  <span className="font-semibold text-gray-700 dark:text-gray-200">{formatCurrency(selectedTotal)}</span>
                </p>
              )}
              <div className="flex items-center gap-2">
                <Button type="button" variant="secondary" size="sm" className="flex-1" onClick={() => { setSelectedTimes([]); setSelectedPackageIds([]) }}>
                  Limpar
                </Button>
                <Button type="button" variant="primary" size="sm" className="flex-1" onClick={handleAgendar}>
                  Agendar {selectionCount > 1 ? `(${selectionCount})` : ''}
                </Button>
              </div>
            </div>
          )}

          <p className="text-[11px] text-gray-400 dark:text-gray-500 text-center">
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
          className="w-60 bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 shadow-xl p-4 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              {popup.slot.startTime} – {popup.slot.endTime}
            </p>
            <button
              onClick={() => setPopup(null)}
              className="p-0.5 text-gray-300 dark:text-gray-600 hover:text-gray-500 dark:hover:text-gray-400 transition-colors"
            >
              <X size={14} />
            </button>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-orange-100 dark:bg-orange-900/20 flex items-center justify-center shrink-0">
                <User size={13} className="text-orange-500" />
              </div>
              <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">{popup.booking.customerName}</p>
            </div>

            <a
              href={`tel:${popup.booking.customerPhone}`}
              className="flex items-center gap-2 text-sm text-orange-600 dark:text-orange-400 hover:text-orange-700 font-medium transition-colors"
              onClick={(e) => e.stopPropagation()}
            >
              <Phone size={13} />
              {popup.booking.customerPhone}
            </a>
          </div>
        </div>
      )}
    </div>
  )
}

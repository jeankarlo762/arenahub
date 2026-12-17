import { useState, useEffect, useCallback, useMemo, type MouseEvent as ReactMouseEvent } from 'react'
import { ChevronLeft, ChevronRight, ArrowRightLeft } from 'lucide-react'
import { Spinner } from '../../components/ui/Spinner'
import type { Booking } from '../../types/booking'
import type { Court } from '../../types/court'
import type { Rental } from '../../types/rental'
import * as bookingsApi from '../../api/bookings.api'
import * as rentalsApi from '../../api/rentals.api'
import { TransferBookingModal } from './TransferBookingModal'
import { RainIndicator } from '../../components/RainIndicator'
import { useRainForecast } from '../../hooks/useRainForecast'
import { toInputDate } from '../../utils/date'
import { slotsForWeekday } from '../../utils/rentalSchedule'

// ─── Constants ────────────────────────────────────────────────────────────────

const HOUR_HEIGHT = 60   // px per hour
const START_HOUR = 7
const END_HOUR = 23
const HOURS = Array.from({ length: END_HOUR - START_HOUR }, (_, i) => START_HOUR + i)
const TOTAL_HEIGHT = HOURS.length * HOUR_HEIGHT

const DAY_NAMES_SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']

type CalView = 'day' | 'week' | 'month'

const VIEW_OPTIONS: { value: CalView; label: string }[] = [
  { value: 'day', label: 'Hoje' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mês' },
]

const COURT_COLORS = [
  { bg: '#FEF9EA', border: '#F2B705', text: '#7a5b02' },  // amarelo
  { bg: '#eff6ff', border: '#3b82f6', text: '#1e40af' },  // blue
  { bg: '#f0fdf4', border: '#22c55e', text: '#14532d' },  // green
  { bg: '#faf5ff', border: '#a855f7', text: '#581c87' },  // purple
  { bg: '#fdf2f8', border: '#ec4899', text: '#831843' },  // pink
  { bg: '#fefce8', border: '#eab308', text: '#713f12' },  // yellow
]

const COURT_COLORS_DARK = [
  { bg: 'rgba(242,183,5,0.15)', border: '#F2B705', text: '#F4C918' },  // amarelo
  { bg: 'rgba(59,130,246,0.15)', border: '#3b82f6', text: '#60a5fa' },  // blue
  { bg: 'rgba(34,197,94,0.15)', border: '#22c55e', text: '#4ade80' },   // green
  { bg: 'rgba(168,85,247,0.15)', border: '#a855f7', text: '#c084fc' },  // purple
  { bg: 'rgba(236,72,153,0.15)', border: '#ec4899', text: '#f472b6' },  // pink
  { bg: 'rgba(234,179,8,0.15)', border: '#eab308', text: '#facc15' },   // yellow
]

const COURT_COLORS_FALLBACK = COURT_COLORS[0]

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getMonday(date: Date): Date {
  const d = new Date(date)
  const day = d.getDay()
  d.setDate(d.getDate() - day + (day === 0 ? -6 : 1))
  d.setHours(0, 0, 0, 0)
  return d
}

function addDays(date: Date, n: number): Date {
  const d = new Date(date)
  d.setDate(d.getDate() + n)
  return d
}

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

function endOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0)
}

function addMonths(date: Date, n: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + n, 1)
}

function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

function minutesToTime(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
}

/** Meia hora (em minutos do dia) sob o ponteiro numa coluna da grade. */
function slotAt(e: ReactMouseEvent<HTMLElement>): number {
  const y = e.clientY - e.currentTarget.getBoundingClientRect().top
  const half = Math.min(Math.max(Math.floor(y / (HOUR_HEIGHT / 2)), 0), HOURS.length * 2 - 1)
  return START_HOUR * 60 + half * 30
}

type Timed = { startTime: string; endTime: string }

function doOverlap(a: Timed, b: Timed): boolean {
  return (
    timeToMinutes(a.startTime) < timeToMinutes(b.endTime) &&
    timeToMinutes(a.endTime) > timeToMinutes(b.startTime)
  )
}

// Assign column lanes to avoid visual overlap
function layoutDay<T extends Timed>(items: T[]): { item: T; col: number; cols: number }[] {
  const sorted = [...items].sort(
    (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime),
  )
  const lanes: T[][] = []
  const assigned: { item: T; col: number }[] = []

  for (const it of sorted) {
    let col = 0
    while (lanes[col]?.some((lb) => doOverlap(lb, it))) col++
    if (!lanes[col]) lanes[col] = []
    lanes[col].push(it)
    assigned.push({ item: it, col })
  }

  return assigned.map(({ item, col }) => {
    const maxCols = assigned
      .filter(({ item: other }) => doOverlap(item, other))
      .reduce((m, { col: c }) => Math.max(m, c + 1), 1)
    return { item, col, cols: maxCols }
  })
}

// Item da grade: um agendamento avulso ou uma ocorrência de mensalista naquele dia.
interface CalItem {
  key: string
  courtId: string
  courtName: string
  startTime: string
  endTime: string
  title: string
  isRental: boolean
  booking?: Booking
}

// ─── Component ────────────────────────────────────────────────────────────────

interface Props {
  courts: Court[]
  onBookingClick: (booking: Booking) => void
  /** Administradores veem o ícone de transferir para outra quadra no card. */
  canTransfer?: boolean
  /** Visão já escolhida pelas abas da tela (Semana/Mês): abre nela e esconde o seletor interno. */
  initialView?: CalView
  /** Clique numa área vazia de um dia (Semana/Dia): abre um novo agendamento nesse dia e horário (HH:mm, de 30 em 30 min). */
  onEmptyDayClick?: (date: string, startTime: string) => void
}

// Só agendamentos confirmados e avulsos podem trocar de quadra (as ocorrências
// de mensalista seguem o cadastro do mensalista).
function isTransferable(b?: Booking): b is Booking {
  return !!b && b.status === 'CONFIRMED'
}

export function BookingsCalendar({ courts, onBookingClick, canTransfer = false, initialView, onEmptyDayClick }: Props) {
  // No celular a grade semanal fica apertada: abre no dia. No desktop abre na semana.
  const [view, setView] = useState<CalView>(() =>
    initialView ? initialView :
    typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches ? 'day' : 'week',
  )
  const [anchor, setAnchor] = useState(() => new Date())
  const [bookings, setBookings] = useState<Booking[]>([])
  const [rentals, setRentals] = useState<Rental[]>([])
  const [loading, setLoading] = useState(false)
  const [isDark, setIsDark] = useState(false)
  const [transferTarget, setTransferTarget] = useState<Booking | null>(null)
  // Meia hora sob o mouse na grade (Semana/Dia), para mostrar onde o clique vai agendar.
  const [hoverSlot, setHoverSlot] = useState<{ day: string; min: number } | null>(null)
  const rainForecast = useRainForecast()

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const update = () => setIsDark(document.documentElement.classList.contains('dark') || mq.matches)
    update()
    const observer = new MutationObserver(update)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    mq.addEventListener('change', update)
    return () => { observer.disconnect(); mq.removeEventListener('change', update) }
  }, [])

  const courtColorMap = useMemo(
    () => new Map(courts.map((c, i) => [
      c.id,
      {
        light: COURT_COLORS[i % COURT_COLORS.length],
        dark: COURT_COLORS_DARK[i % COURT_COLORS_DARK.length],
      },
    ])),
    [courts],
  )

  // Intervalo exibido em cada modo (mês: da 1ª ao último dia, em semanas completas seg–dom).
  const monday = getMonday(anchor)
  const { rangeStart, rangeEnd } = useMemo(() => {
    if (view === 'day') {
      const d = new Date(anchor); d.setHours(0, 0, 0, 0)
      return { rangeStart: d, rangeEnd: d }
    }
    if (view === 'week') return { rangeStart: getMonday(anchor), rangeEnd: addDays(getMonday(anchor), 6) }
    return { rangeStart: getMonday(startOfMonth(anchor)), rangeEnd: addDays(getMonday(endOfMonth(anchor)), 6) }
  }, [view, anchor])

  const days = view === 'day'
    ? [rangeStart]
    : Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const monthDays = view === 'month'
    ? Array.from({ length: Math.round((rangeEnd.getTime() - rangeStart.getTime()) / 86400000) + 1 }, (_, i) => addDays(rangeStart, i))
    : []
  const todayStr = toInputDate(new Date())

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [data, activeRentals] = await Promise.all([
        bookingsApi.listBookings({
          startDate: toInputDate(rangeStart),
          endDate: toInputDate(rangeEnd),
        }),
        // Mensalistas ativos: falha ao carregar não pode esconder os agendamentos.
        rentalsApi.listRentals({ active: true }).catch(() => [] as Rental[]),
      ])
      setBookings(data)
      setRentals(activeRentals)
    } finally {
      setLoading(false)
    }
  }, [rangeStart, rangeEnd])

  useEffect(() => { load() }, [load])

  const courtIds = useMemo(() => new Set(courts.map((c) => c.id)), [courts])

  // Agendamentos do dia + as ocorrências dos mensalistas ativos que caem nele
  // (dia da semana, período início/fim e quadra de cada configuração).
  function itemsForDay(day: Date): CalItem[] {
    const key = toInputDate(day)
    const weekday = day.getDay()

    const dayBookings = bookings.filter((b) => b.date.slice(0, 10) === key)
    // Ocorrências de mensalista já geradas na agenda (inclusive as canceladas: data liberada).
    const generated = new Set(
      dayBookings.filter((b) => b.rentalId).map((b) => `${b.rentalId}|${b.startTime}`),
    )

    const bookingItems: CalItem[] = dayBookings
      .filter((b) => b.status !== 'CANCELLED')
      .map((b) => ({
        key: b.id,
        courtId: b.courtId,
        courtName: b.court?.name ?? '—',
        startTime: b.startTime,
        endTime: b.endTime,
        title: b.customerName,
        isRental: b.source === 'RENTAL',
        booking: b,
      }))

    const rentalItems: CalItem[] = rentals
      .filter(
        (r) =>
          r.active &&
          r.courtId &&
          courtIds.has(r.courtId) &&
          r.weekdays.includes(weekday) &&
          r.startDate.slice(0, 10) <= key &&
          (!r.endDate || r.endDate.slice(0, 10) >= key),
      )
      .flatMap((r) =>
        // Só desenha o bloqueio virtual onde a agenda ainda não tem a ocorrência (além do horizonte gerado).
        slotsForWeekday(r.weekdays, r.slots, weekday).filter((slot) => !generated.has(`${r.id}|${slot.startTime}`)).map((slot, i) => ({
          key: `rental-${r.id}-${i}`,
          courtId: r.courtId as string,
          courtName: r.court?.name ?? '—',
          startTime: slot.startTime,
          endTime: slot.endTime,
          title: r.clientName,
          isRental: true,
        })),
      )

    return [...bookingItems, ...rentalItems]
  }

  const rangeLabel =
    view === 'day'
      ? anchor.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })
      : view === 'week'
        ? `${days[0].toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })} – ${days[6].toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })}`
        : anchor.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

  function step(dir: 1 | -1) {
    setAnchor((a) => (view === 'day' ? addDays(a, dir) : view === 'week' ? addDays(a, 7 * dir) : addMonths(a, dir)))
  }

  function openDay(day: Date) {
    setAnchor(day)
    setView('day')
  }

  return (
    <div className="flex flex-col bg-surface rounded-2xl border border-border overflow-hidden">

      {/* ── Toolbar ── */}
      <div className="flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-3 border-b border-gray-100 dark:border-gray-800 flex-wrap">
        <div className={`rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden shrink-0 ${initialView ? 'hidden' : 'flex'}`}>
          {VIEW_OPTIONS.map((o) => (
            <button
              key={o.value}
              onClick={() => {
                setView(o.value)
                if (o.value === 'day') setAnchor(new Date())
              }}
              className={`px-3 py-1.5 text-sm font-medium transition-colors ${
                view === o.value
                  ? 'bg-orange-500 text-white'
                  : 'text-fg hover:bg-gray-50 dark:hover:bg-gray-800'
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
        <div className="flex items-center shrink-0">
          <button
            onClick={() => step(-1)}
            aria-label="Anterior"
            className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors text-fg-muted"
          >
            <ChevronLeft size={18} />
          </button>
          <button
            onClick={() => step(1)}
            aria-label="Próximo"
            className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors text-fg-muted"
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <button
          onClick={() => setAnchor(new Date())}
          className="px-3 py-1.5 text-sm font-medium rounded-lg border border-gray-200 dark:border-gray-700 text-fg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors shrink-0"
        >
          Ir p/ hoje
        </button>
        <span className="text-sm font-semibold text-gray-800 dark:text-gray-200 capitalize basis-full sm:basis-auto order-last sm:order-none">{rangeLabel}</span>
        {loading && <Spinner size="sm" className="text-orange-500 ml-1" />}

        {/* Court legend */}
        <div className="sm:ml-auto flex items-center gap-x-3 gap-y-1 flex-wrap basis-full sm:basis-auto">
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-sm border border-dashed border-gray-400" />
            <span className="text-xs text-fg-muted">Mensalista</span>
          </div>
          {courts.map((court) => {
            const colorSet = courtColorMap.get(court.id)
            const borderColor = colorSet?.light.border
            return (
              <div key={court.id} className="flex items-center gap-1.5">
                <div
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: borderColor }}
                />
                <span className="text-xs text-fg-muted truncate max-w-[120px]">{court.name}</span>
              </div>
            )
          })}
        </div>
      </div>

      {/* ── Mês ── */}
      {view === 'month' && (
        <div>
          <div className="grid grid-cols-7 border-b border-gray-100 dark:border-gray-800">
            {DAY_NAMES_SHORT.map((n) => (
              <p key={n} className="py-2 text-center text-[11px] sm:text-xs font-medium text-gray-400 dark:text-gray-500 uppercase">{n}</p>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {monthDays.map((day) => {
              const key = toInputDate(day)
              const inMonth = day.getMonth() === anchor.getMonth()
              const isToday = key === todayStr
              const items = itemsForDay(day).sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime))
              return (
                <button
                  key={key}
                  onClick={() => openDay(day)}
                  className={`min-h-[64px] sm:min-h-[96px] p-1 sm:p-1.5 border-b border-r border-gray-100 dark:border-gray-800 text-left flex flex-col gap-1 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors ${inMonth ? '' : 'opacity-40'}`}
                >
                  <span
                    className={`text-xs sm:text-sm font-semibold w-6 h-6 flex items-center justify-center rounded-full ${
                      isToday ? 'bg-orange-500 text-white' : 'text-gray-800 dark:text-gray-200'
                    }`}
                  >
                    {day.getDate()}
                  </span>
                  {/* Celular: bolinhas coloridas + contagem. Telas maiores: chips com horário. */}
                  <div className="sm:hidden flex flex-wrap gap-0.5">
                    {items.slice(0, 6).map((it) => (
                      <span
                        key={it.key}
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: (courtColorMap.get(it.courtId)?.light ?? COURT_COLORS_FALLBACK).border }}
                      />
                    ))}
                  </div>
                  <div className="hidden sm:flex flex-col gap-0.5 min-w-0">
                    {items.slice(0, 3).map((it) => {
                      const set = courtColorMap.get(it.courtId)
                      const c = (isDark ? set?.dark : set?.light) ?? (isDark ? COURT_COLORS_DARK[0] : COURT_COLORS[0])
                      return (
                        <span
                          key={it.key}
                          className="text-[10px] leading-tight truncate rounded px-1 py-0.5"
                          style={{ backgroundColor: c.bg, color: c.text, borderLeft: `2px solid ${c.border}` }}
                        >
                          {it.startTime} {it.title}
                        </span>
                      )
                    })}
                    {items.length > 3 && (
                      <span className="text-[10px] text-fg-muted">+{items.length - 3} mais</span>
                    )}
                  </div>
                  {items.length > 0 && (
                    <span className="sm:hidden text-[10px] font-semibold text-fg-muted">{items.length}</span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* ── Calendar grid ── */}
      {view !== 'month' && (
      <div className="overflow-auto">
        <div className={view === 'week' ? 'min-w-[640px]' : ''}>

          {/* Day headers */}
          <div className="flex border-b border-gray-100 dark:border-gray-800 sticky top-0 bg-white dark:bg-gray-900 z-20">
            {/* Gutter (fixo à esquerda ao rolar a semana na horizontal no celular) */}
            <div className="w-14 shrink-0 border-r border-gray-100 dark:border-gray-800 sticky left-0 z-10 bg-white dark:bg-gray-900" />
            {days.map((day, i) => {
              const isToday = toInputDate(day) === todayStr
              return (
                <div
                  key={i}
                  className={`flex-1 py-2 text-center border-r border-gray-100 dark:border-gray-800 last:border-0 ${isToday ? 'bg-orange-50 dark:bg-orange-900/20' : ''}`}
                >
                  <p className="text-xs font-medium text-gray-400 dark:text-gray-500 uppercase">{DAY_NAMES_SHORT[(day.getDay() + 6) % 7]}</p>
                  <p
                    className={`text-xl font-bold leading-tight mt-0.5 mx-auto w-9 h-9 flex items-center justify-center rounded-full ${
                      isToday ? 'bg-orange-500 text-white' : 'text-gray-900 dark:text-gray-100'
                    }`}
                  >
                    {day.getDate()}
                  </p>
                </div>
              )
            })}
          </div>

          {/* Time + day body */}
          <div className="flex" style={{ height: TOTAL_HEIGHT }}>

            {/* Hour labels gutter */}
            <div className="w-14 shrink-0 border-r border-gray-100 dark:border-gray-800 sticky left-0 z-10 bg-white dark:bg-gray-900">
              {HOURS.map((hour) => (
                <div
                  key={hour}
                  className="absolute w-full flex items-start justify-end pr-2"
                  style={{ top: (hour - START_HOUR) * HOUR_HEIGHT - 8 }}
                >
                  <span className="text-[11px] text-gray-400 dark:text-gray-500 leading-none">
                    {String(hour).padStart(2, '0')}:00
                  </span>
                </div>
              ))}
            </div>

            {/* Day columns */}
            {days.map((day, di) => {
              const dayStr = toInputDate(day)
              const isToday = dayStr === todayStr
              const laid = layoutDay(itemsForDay(day))

              return (
                <div
                  key={di}
                  onClick={onEmptyDayClick ? (e) => onEmptyDayClick(dayStr, minutesToTime(slotAt(e))) : undefined}
                  onMouseMove={onEmptyDayClick ? (e) => {
                    const min = slotAt(e)
                    if (hoverSlot?.day !== dayStr || hoverSlot.min !== min) setHoverSlot({ day: dayStr, min })
                  } : undefined}
                  onMouseLeave={onEmptyDayClick ? () => setHoverSlot(null) : undefined}
                  className={`flex-1 relative border-r border-gray-100 dark:border-gray-800 last:border-0 ${onEmptyDayClick ? 'cursor-pointer' : ''} ${isToday ? 'bg-orange-50/30 dark:bg-orange-900/10' : ''}`}
                >
                  {/* Onde o clique vai agendar */}
                  {onEmptyDayClick && hoverSlot?.day === dayStr && (
                    <div
                      className="absolute left-0.5 right-0.5 rounded-md bg-primary-soft border border-dashed border-primary-500/60 pointer-events-none flex items-start px-1.5 pt-0.5"
                      style={{ top: (hoverSlot.min - START_HOUR * 60) / 60 * HOUR_HEIGHT, height: HOUR_HEIGHT / 2 }}
                    >
                      <span className="text-[10px] font-semibold text-primary-soft-fg">+ {minutesToTime(hoverSlot.min)}</span>
                    </div>
                  )}
                  {/* Hour dividers */}
                  {HOURS.map((hour) => (
                    <div
                      key={hour}
                      className="absolute left-0 right-0 border-t border-gray-100 dark:border-gray-800"
                      style={{ top: (hour - START_HOUR) * HOUR_HEIGHT }}
                    />
                  ))}
                  {/* Half-hour dividers */}
                  {HOURS.map((hour) => (
                    <div
                      key={`h-${hour}`}
                      className="absolute left-0 right-0 border-t border-dashed border-gray-100 dark:border-gray-800"
                      style={{ top: (hour - START_HOUR) * HOUR_HEIGHT + HOUR_HEIGHT / 2 }}
                    />
                  ))}

                  {/* Agendamentos e mensalistas */}
                  {laid.map(({ item, col, cols }) => {
                    const startMin = timeToMinutes(item.startTime)
                    const endMin = timeToMinutes(item.endTime)
                    const top = Math.max(0, (startMin - START_HOUR * 60) / 60 * HOUR_HEIGHT) + 1
                    const height = Math.max((endMin - startMin) / 60 * HOUR_HEIGHT - 2, 20)
                    const left = `calc(${(col / cols) * 100}% + 2px)`
                    const width = `calc(${100 / cols}% - 4px)`
                    const colorSet = courtColorMap.get(item.courtId)
                    const color = isDark
                      ? (colorSet?.dark ?? COURT_COLORS_DARK[0])
                      : (colorSet?.light ?? COURT_COLORS[0])
                    const isShort = height < 38
                    const isRental = item.isRental
                    const isNoShow = item.booking?.status === 'NO_SHOW'
                    const title = isRental ? `Mensalista · ${item.title}` : item.title

                    const showTransfer = canTransfer && isTransferable(item.booking)
                    const clickable = !!item.booking

                    return (
                      <div
                        key={item.key}
                        role={clickable ? 'button' : undefined}
                        tabIndex={clickable ? 0 : undefined}
                        // Card nunca deixa o clique chegar na coluna do dia (que abriria um novo agendamento).
                        onClick={(e) => {
                          e.stopPropagation()
                          if (clickable) onBookingClick(item.booking as Booking)
                        }}
                        onKeyDown={clickable ? (e) => {
                          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault()
                            onBookingClick(item.booking as Booking)
                          }
                        } : undefined}
                        title={isRental ? `Mensalista: ${item.title} · ${item.startTime}–${item.endTime} · ${item.courtName}` : undefined}
                        className={`group absolute rounded-md overflow-hidden text-left transition-opacity focus:outline-none ${clickable ? 'cursor-pointer hover:opacity-80' : 'cursor-default'} ${isNoShow ? 'opacity-50' : ''}`}
                        style={{
                          top,
                          height,
                          left,
                          width,
                          backgroundColor: color.bg,
                          borderLeft: `3px ${isRental ? 'dashed' : 'solid'} ${color.border}`,
                          ...(isRental && {
                            backgroundImage: `repeating-linear-gradient(45deg, transparent 0 6px, ${color.border}22 6px 12px)`,
                          }),
                        }}
                      >
                        <div className={`px-1.5 py-0.5 h-full flex flex-col justify-center ${showTransfer ? 'pr-6' : ''}`}>
                          <p
                            className={`text-[11px] font-semibold leading-tight truncate ${isNoShow ? 'line-through' : ''}`}
                            style={{ color: color.text }}
                          >
                            {isShort ? `${item.startTime} ${title}` : title}
                          </p>
                          {!isShort && (
                            <div className="flex items-center gap-1 min-w-0">
                              <p
                                className="text-[10px] leading-tight truncate opacity-80 min-w-0"
                                style={{ color: color.text }}
                              >
                                {item.startTime}–{item.endTime} · {item.courtName}
                              </p>
                              <RainIndicator
                                forecast={rainForecast}
                                date={toInputDate(day)}
                                startTime={item.startTime}
                                endTime={item.endTime}
                                size={10}
                                className="shrink-0 rounded bg-white/80 dark:bg-gray-900/70 px-0.5"
                              />
                            </div>
                          )}
                        </div>
                        {showTransfer && (
                          <button
                            type="button"
                            title="Transferir para outra quadra"
                            aria-label="Transferir para outra quadra"
                            onClick={(e) => { e.stopPropagation(); setTransferTarget(item.booking as Booking) }}
                            className="absolute top-0.5 right-0.5 p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
                            style={{ color: color.text }}
                          >
                            <ArrowRightLeft size={12} />
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </div>
      </div>
      )}

      {canTransfer && (
        <TransferBookingModal
          open={!!transferTarget}
          onClose={() => setTransferTarget(null)}
          onSuccess={load}
          booking={transferTarget}
          courts={courts}
        />
      )}
    </div>
  )
}

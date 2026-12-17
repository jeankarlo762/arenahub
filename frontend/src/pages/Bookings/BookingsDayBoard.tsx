import { useCallback, useEffect, useMemo, useState } from 'react'
import { Spinner } from '../../components/ui/Spinner'
import { Badge } from '../../components/ui/Badge'
import { useLiveRefresh } from '../../hooks/useLiveRefresh'
import type { Booking } from '../../types/booking'
import type { AvailabilitySlot, Court } from '../../types/court'
import * as bookingsApi from '../../api/bookings.api'
import * as courtsApi from '../../api/courts.api'
import { formatCurrency, PAYMENT_METHOD_LABELS } from '../../utils/format'
import { cn } from '../../utils/cn'

// Agenda do dia no visual Pulso: uma coluna por quadra, uma linha por horário. Cada célula mostra a
// reserva (cor pela situação: pago, aguardando pagamento, mensalista, rotativo) ou o horário livre com
// o preço. Clicar numa reserva abre o detalhe; clicar num horário livre abre o formulário já preenchido.

interface Props {
  courts: Court[]
  /** Dia mostrado, no formato AAAA-MM-DD. */
  date: string
  onBookingClick: (booking: Booking) => void
  onFreeSlotClick: (courtId: string, date: string, startTime: string) => void
  /** Muda quando algo foi salvo fora daqui (formulário, detalhe): recarrega o dia. */
  refreshKey: number
}

type Tone = 'paid' | 'pending' | 'rental' | 'rotating' | 'free' | 'off'

const TONE_CLASS: Record<Tone, string> = {
  paid: 'bg-tone-green-bg text-tone-green-fg',
  pending: 'bg-tone-amber-bg text-tone-amber-fg',
  rotating: 'bg-tone-sky-bg text-tone-sky-fg',
  rental: 'bg-surface-hover text-fg border border-border',
  free: 'border border-dashed border-border text-fg-muted hover:border-fg-muted hover:bg-surface-hover',
  off: 'border border-dashed border-border text-fg-muted opacity-60',
}

const FALLBACK_TIMES = Array.from({ length: 16 }, (_, i) => `${String(7 + i).padStart(2, '0')}:00`)

function spots(taken: number, capacity?: number | null) {
  return capacity ? `${taken} de ${capacity} vagas` : `${taken} ${taken === 1 ? 'inscrito' : 'inscritos'}`
}

function describeBooking(b: Booking): { tone: Tone; title: string; sub: string } {
  if (b.rotating) return { tone: 'rotating', title: 'Rotativo', sub: spots(b.participants?.length ?? 0, b.capacity) }
  if (b.status === 'NO_SHOW') return { tone: 'off', title: b.customerName, sub: 'Não compareceu' }
  if (b.source === 'RENTAL') return { tone: 'rental', title: b.customerName, sub: 'Mensalista' }
  if (b.payment?.status === 'PAID') {
    const method = PAYMENT_METHOD_LABELS[b.payment.method]
    return { tone: 'paid', title: b.customerName, sub: method ? `Pago · ${method}` : 'Pago' }
  }
  return { tone: 'pending', title: b.customerName, sub: 'Aguardando pagamento' }
}

const CELL = 'rounded-[14px] px-3 py-2 min-h-[58px] w-full flex flex-col justify-center text-left transition-colors min-w-0'

export function BookingsDayBoard({ courts, date, onBookingClick, onFreeSlotClick, refreshKey }: Props) {
  const [bookings, setBookings] = useState<Booking[]>([])
  const [slotsByCourt, setSlotsByCourt] = useState<Record<string, AvailabilitySlot[]>>({})
  const [loading, setLoading] = useState(true)

  const courtIds = courts.map((c) => c.id).join(',')

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    const ids = courtIds ? courtIds.split(',') : []
    const [bookingsRes, ...availabilityRes] = await Promise.allSettled([
      bookingsApi.listBookings({ date }),
      ...ids.map((id) => courtsApi.getCourtAvailability(id, date)),
    ])
    if (bookingsRes.status === 'fulfilled') {
      setBookings((bookingsRes.value as Booking[]).filter((b) => b.status !== 'CANCELLED'))
    }
    const next: Record<string, AvailabilitySlot[]> = {}
    availabilityRes.forEach((res, i) => {
      if (res.status === 'fulfilled') next[ids[i]] = (res.value as { slots?: AvailabilitySlot[] }).slots ?? []
    })
    setSlotsByCourt(next)
    setLoading(false)
  }, [courtIds, date])

  useEffect(() => { load() }, [load, refreshKey])
  // Reservas feitas pelo link público ou em outro computador aparecem sozinhas.
  useLiveRefresh(() => load(true), { interval: 30_000 })

  // Linhas: todos os horários de início das quadras + reservas fora da grade (avulsas).
  const times = useMemo(() => {
    const set = new Set<string>()
    Object.values(slotsByCourt).forEach((slots) => slots.forEach((s) => set.add(s.startTime)))
    bookings.forEach((b) => set.add(b.startTime))
    return set.size > 0 ? [...set].sort() : FALLBACK_TIMES
  }, [slotsByCourt, bookings])

  if (courts.length === 0) {
    return <p className="text-sm text-fg-muted text-center py-10">Nenhuma quadra ativa para mostrar na agenda.</p>
  }
  if (loading) {
    return <div className="flex justify-center py-16"><Spinner size="lg" className="text-orange-500" /></div>
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-x-auto">
        <div
          className="grid gap-1.5 items-stretch"
          style={{ gridTemplateColumns: `52px repeat(${courts.length}, minmax(150px, 1fr))`, minWidth: 52 + courts.length * 156 }}
        >
          <div />
          {courts.map((c) => (
            <div key={c.id} className="px-1 pb-1 text-xs text-fg-muted truncate">
              {c.name}{c.type ? ` — ${c.type}` : ''}
            </div>
          ))}

          {times.map((time) => (
            <div key={time} className="contents">
              <div className="pt-2 text-[11px] text-fg-muted tabular-nums">{time}</div>
              {courts.map((c) => {
                const booking = bookings.find((b) => b.courtId === c.id && b.startTime <= time && time < b.endTime)
                if (booking) {
                  const d = describeBooking(booking)
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onBookingClick(booking)}
                      title={`${d.title} · ${booking.startTime}–${booking.endTime} · ${d.sub}`}
                      className={cn(CELL, TONE_CLASS[d.tone], 'hover:brightness-110')}
                    >
                      <span className="text-[13px] font-semibold truncate">{d.title}</span>
                      <span className="text-xs truncate">{d.sub}</span>
                    </button>
                  )
                }

                const slot = slotsByCourt[c.id]?.find((s) => s.startTime === time)
                if (!slot) return <div key={c.id} aria-hidden />

                if (slot.rotating) {
                  const full = slot.spotsLeft === 0
                  return (
                    <button
                      key={c.id}
                      type="button"
                      disabled={full}
                      onClick={() => onFreeSlotClick(c.id, date, time)}
                      className={cn(CELL, TONE_CLASS.rotating, full ? 'cursor-default' : 'hover:brightness-110')}
                    >
                      <span className="text-[13px] font-semibold truncate">Rotativo</span>
                      <span className="text-xs truncate">{full ? 'Esgotado' : spots(slot.participants ?? 0, slot.capacity)}</span>
                    </button>
                  )
                }

                if (slot.available) {
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onFreeSlotClick(c.id, date, time)}
                      title={`Reservar ${c.name} às ${time}`}
                      className={cn(CELL, TONE_CLASS.free)}
                    >
                      <span className="text-[13px] font-medium">Livre</span>
                      <span className="text-xs">{formatCurrency(Number(slot.price))}</span>
                    </button>
                  )
                }

                // Ocupado sem reserva carregada: horário fixo de mensalista ou bloqueio.
                const name = slot.rental?.clientName ?? slot.booking?.customerName
                return (
                  <div key={c.id} className={cn(CELL, name ? TONE_CLASS.rental : TONE_CLASS.off)}>
                    <span className="text-[13px] font-semibold truncate">{name ?? 'Indisponível'}</span>
                    <span className="text-xs truncate">{slot.rental ? 'Mensalista' : name ? 'Reservado' : 'Bloqueado'}</span>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <Badge label="Pago" variant="green" />
        <Badge label="Aguardando pagamento" variant="yellow" />
        <Badge label="Mensalista" variant="gray" />
        <Badge label="Rotativo" variant="sky" />
      </div>
    </div>
  )
}

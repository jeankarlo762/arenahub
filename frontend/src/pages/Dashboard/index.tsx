import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLiveRefresh } from '../../hooks/useLiveRefresh'
import { useNavigate } from 'react-router-dom'
import { Layout } from '../../components/layout/Layout'
import { Card } from '../../components/ui/Card'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { AlertTriangle, ReceiptText, Wallet, CalendarClock, ArrowRight } from 'lucide-react'
import * as bookingsApi from '../../api/bookings.api'
import * as financialApi from '../../api/financial.api'
import * as courtsApi from '../../api/courts.api'
import * as barApi from '../../api/bar.api'
import * as rentalsApi from '../../api/rentals.api'
import type { OverduePayment } from '../../api/rentals.api'
import type { Booking, BookingSource } from '../../types/booking'
import type { BarOrder } from '../../types/bar'
import type { Court } from '../../types/court'
import type { DailyRevenue, FinancialSummary } from '../../types/financial'
import { formatCurrency } from '../../utils/format'
import { formatDate } from '../../utils/date'
import { useAuthStore } from '../../store/auth.store'
import { cn } from '../../utils/cn'

// ── Horário de Brasília (mesmo fuso do HeaderClock) ───────────────────────────

const TZ = 'America/Sao_Paulo'
const ymdFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
const hmFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false })

function brasilia(now: Date) {
  const [h, m] = hmFmt.format(now).split(':').map(Number)
  return { date: ymdFmt.format(now), minutes: (h % 24) * 60 + m }
}

const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}
const fmtMin = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

const DAY_START = 7 * 60
const DAY_END = 23 * 60
const DAY_SPAN = DAY_END - DAY_START
const REFRESH_MS = 60_000

const SOURCE_LABEL: Record<BookingSource, string> = { MANUAL: 'Balcão', PUBLIC: 'Online', RENTAL: 'Mensalista' }
const SOURCE_BLOCK: Record<BookingSource, string> = {
  MANUAL: 'bg-tone-gray-bg text-tone-gray-fg',
  PUBLIC: 'bg-tone-sky-bg text-tone-sky-fg',
  RENTAL: 'bg-tone-indigo-bg text-tone-indigo-fg',
}
const SOURCE_DOT: Record<BookingSource, string> = {
  MANUAL: 'bg-tone-gray-solid',
  PUBLIC: 'bg-tone-sky-solid',
  RENTAL: 'bg-tone-indigo-solid',
}

const isPaid = (b: Booking) => b.payment?.status === 'PAID'

// ── Pequenos blocos ───────────────────────────────────────────────────────────

function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between flex-wrap gap-x-3 gap-y-2 mb-4">
      <h2 className="text-sm font-semibold tracking-tight text-fg">{children}</h2>
      {action}
    </div>
  )
}

function Skeleton({ className }: { className?: string }) {
  return <div className={cn('bg-surface-hover rounded-lg animate-pulse', className)} />
}

// `accent`: o indicador principal da tela vai na cor da marca (um só por tela, como no visual Pulso).
function Kpi({ label, value, hint, children, loading, accent = false }: {
  label: string; value: string; hint?: string; children?: React.ReactNode; loading: boolean; accent?: boolean
}) {
  if (loading) return <Card className="p-4"><Skeleton className="h-16" /></Card>
  return (
    <div
      className={cn(
        'rounded-2xl border p-4 sm:p-5 min-w-0',
        accent ? 'bg-primary-500 border-primary-500 text-on-brand' : 'bg-surface border-border shadow-card',
      )}
    >
      <p className={cn('text-xs', accent ? 'text-on-brand' : 'text-fg-muted')}>{label}</p>
      <p className={cn('text-xl min-[400px]:text-2xl font-semibold tracking-tight mt-1 break-words', accent ? 'text-on-brand' : 'text-fg')}>{value}</p>
      {children}
      {hint && <p className={cn('text-xs mt-1', accent ? 'text-on-brand' : 'text-fg-muted')}>{hint}</p>}
    </div>
  )
}

// ── Página ────────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const navigate = useNavigate()
  const isAdmin = useAuthStore((s) => s.user?.role) === 'ADMIN'
  const firstName = useAuthStore((s) => s.user?.name)?.split(' ')[0] ?? ''

  const [now, setNow] = useState(() => new Date())
  const { date: today, minutes: nowMin } = brasilia(now)

  const [bookings, setBookings] = useState<Booking[]>([])
  const [courts, setCourts] = useState<Court[]>([])
  const [summary, setSummary] = useState<FinancialSummary | null>(null)
  const [openOrders, setOpenOrders] = useState<BarOrder[]>([])
  const [overdue, setOverdue] = useState<OverduePayment[]>([])
  const [pending, setPending] = useState<Booking[]>([])
  const [week, setWeek] = useState<DailyRevenue[]>([])
  const [loading, setLoading] = useState(true)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)

  // Relógio interno (a cada 30s) para blocos "ao vivo" e linha do horário atual.
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(id)
  }, [])

  const pendingSince = useMemo(() => {
    const d = new Date()
    d.setDate(d.getDate() - 90)
    return ymdFmt.format(d)
  }, [])

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    const day = brasilia(new Date()).date
    const weekStart = new Date()
    weekStart.setDate(weekStart.getDate() - 6)
    const [bRes, cRes, fRes, oRes, ovRes, pRes, wRes] = await Promise.allSettled([
      bookingsApi.listBookings({ date: day }),
      courtsApi.listCourts({ active: true }),
      isAdmin ? financialApi.getSummary({ startDate: day, endDate: day }) : Promise.resolve(null),
      barApi.listOrders('OPEN'),
      rentalsApi.getOverduePayments(),
      bookingsApi.listBookings({ status: 'COMPLETED', startDate: pendingSince }),
      isAdmin
        ? financialApi.getDailyRevenue({ startDate: ymdFmt.format(weekStart), endDate: day, source: 'all' })
        : Promise.resolve([] as DailyRevenue[]),
    ])
    if (bRes.status === 'fulfilled') setBookings(bRes.value)
    if (cRes.status === 'fulfilled') setCourts(cRes.value)
    if (fRes.status === 'fulfilled') setSummary(fRes.value)
    if (oRes.status === 'fulfilled') setOpenOrders(oRes.value)
    if (ovRes.status === 'fulfilled') setOverdue(ovRes.value)
    if (pRes.status === 'fulfilled') {
      setPending(pRes.value.filter((b) => !b.payment || b.payment.status === 'PENDING'))
    }
    if (wRes.status === 'fulfilled') setWeek(wRes.value)
    setLastUpdated(new Date())
    setLoading(false)
  }, [isAdmin, pendingSince])

  useEffect(() => { load() }, [load])
  // Atualiza sozinho, pausa com a aba em segundo plano e consulta na hora ao voltar pra ela.
  useLiveRefresh(() => load(true), { interval: REFRESH_MS })

  // ── Derivados ──
  const active = useMemo(
    () => bookings.filter((b) => b.status !== 'CANCELLED').sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [bookings],
  )

  const revenue = summary
    ? summary.received
    : active.filter(isPaid).reduce((s, b) => s + Number(b.payment?.amount ?? b.totalPrice), 0)
  const toReceive = active.filter((b) => !isPaid(b)).reduce((s, b) => s + Number(b.totalPrice), 0)

  const bookedMin = active.reduce((s, b) => {
    const a = Math.max(toMin(b.startTime), DAY_START)
    const e = Math.min(toMin(b.endTime), DAY_END)
    return s + Math.max(0, e - a)
  }, 0)
  const occupancy = courts.length ? Math.min(100, Math.round((bookedMin / (courts.length * DAY_SPAN)) * 100)) : 0

  const live = (courtId: string) =>
    active.find((b) => b.courtId === courtId && toMin(b.startTime) <= nowMin && nowMin < toMin(b.endTime))
  const nextAfterNow = (courtId: string) =>
    active.find((b) => b.courtId === courtId && toMin(b.startTime) > nowMin)

  const arriving = active.filter((b) => toMin(b.startTime) > nowMin && b.status === 'CONFIRMED').slice(0, 4)

  const staleOrders = openOrders.filter((o) => now.getTime() - new Date(o.createdAt).getTime() > 60 * 60 * 1000)

  const attention = [
    ...pending.slice(0, 4).map((b) => ({
      key: `p-${b.id}`,
      icon: Wallet,
      tone: 'bg-tone-amber-bg text-tone-amber-fg',
      title: `${b.customerName} — pagamento pendente`,
      sub: `${b.court?.name ?? '—'} · ${formatDate(b.date, 'dd/MM')} ${b.startTime} · ${formatCurrency(Number(b.totalPrice))}`,
      action: 'Receber',
      to: '/bookings',
    })),
    ...overdue.slice(0, 4).map((p) => ({
      key: `o-${p.id}`,
      icon: AlertTriangle,
      tone: 'bg-tone-red-bg text-tone-red-fg',
      title: `${p.rental.clientName} — mensalidade em atraso`,
      sub: `Venceu em ${new Date(p.dueDate).toLocaleDateString('pt-BR')} · ${formatCurrency(Number(p.amount))}`,
      action: 'Cobrar',
      to: '/rentals',
    })),
    ...staleOrders.slice(0, 4).map((o) => ({
      key: `c-${o.id}`,
      icon: ReceiptText,
      tone: 'bg-tone-sky-bg text-tone-sky-fg',
      title: `Comanda #${o.number} — ${o.customerName}`,
      sub: `Aberta há mais de 1h · ${formatCurrency(Number(o.total))}`,
      action: 'Fechar',
      to: '/comandas',
    })),
  ]
  const attentionTotal = pending.length + overdue.length + staleOrders.length

  // Faturamento dos últimos 7 dias (uma barra por dia; hoje em destaque).
  const weekBars = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now)
    d.setDate(d.getDate() - (6 - i))
    const date = ymdFmt.format(d)
    const revenue = Number(week.find((w) => w.date.slice(0, 10) === date)?.revenue ?? 0)
    return { date, revenue, label: formatDate(date, 'EEE').replace('.', '') }
  })
  const weekMax = Math.max(1, ...weekBars.map((w) => w.revenue))
  const weekTotal = weekBars.reduce((s, w) => s + w.revenue, 0)

  // Ocupação de hoje por quadra (minutos reservados dentro do horário de funcionamento).
  const courtOccupancy = courts.map((c) => {
    const minutes = active.filter((b) => b.courtId === c.id).reduce((s, b) => {
      const a = Math.max(toMin(b.startTime), DAY_START)
      const e = Math.min(toMin(b.endTime), DAY_END)
      return s + Math.max(0, e - a)
    }, 0)
    return { id: c.id, name: c.name, pct: Math.min(100, Math.round((minutes / DAY_SPAN) * 100)) }
  })

  const unpaid = active.filter((b) => !isPaid(b))
  const openOrdersTotal = openOrders.reduce((s, o) => s + Number(o.total), 0)
  const greeting = nowMin < 12 * 60 ? 'Bom dia' : nowMin < 18 * 60 ? 'Boa tarde' : 'Boa noite'

  const nowPct = ((nowMin - DAY_START) / DAY_SPAN) * 100
  const showNow = nowMin >= DAY_START && nowMin <= DAY_END
  const hours = Array.from({ length: DAY_SPAN / 60 + 1 }, (_, i) => 7 + i)

  return (
    <Layout title="Hoje" hideTitle>
      <div className="flex flex-col gap-4">
        {/* Saudação + ações (visual Pulso) */}
        <div className="flex items-end justify-between flex-wrap gap-x-4 gap-y-3">
          <div className="min-w-0">
            <h1 className="hidden lg:block text-2xl font-semibold tracking-tight text-fg">
              {greeting}{firstName ? `, ${firstName}` : ''}
            </h1>
            <p className="text-sm text-fg-muted">
              <span className="capitalize">{formatDate(today, "EEEE, dd 'de' MMMM")}</span>
              {lastUpdated && (
                <span> · atualizado às {lastUpdated.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: TZ })}</span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={() => navigate('/bookings')}>Ver agenda</Button>
            <Button onClick={() => navigate('/bookings')}>Novo agendamento</Button>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <Kpi accent loading={loading} label="Faturamento hoje" value={formatCurrency(revenue)} hint="Pagamentos recebidos" />
          <Kpi
            loading={loading}
            label="Agendamentos hoje"
            value={String(active.length)}
            hint={unpaid.length > 0 ? `${unpaid.length} aguardando pagamento · ${formatCurrency(toReceive)}` : 'Todos pagos'}
          />
          <Kpi loading={loading} label="Ocupação" value={`${occupancy}%`} hint={`${active.filter((b) => b.source === 'PUBLIC').length} online · ${active.filter((b) => b.source === 'RENTAL').length} mensalistas`} />
          <Kpi
            loading={loading}
            label="Comandas abertas"
            value={String(openOrders.length)}
            hint={openOrders.length > 0 ? `${formatCurrency(openOrdersTotal)} em aberto` : 'Nenhuma em aberto'}
          />
        </div>

        {/* Faturamento da semana + Próximos horários */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          {isAdmin && (
            <Card className="xl:col-span-2 flex flex-col">
              <SectionTitle action={<span className="text-xs text-fg-muted">{formatCurrency(weekTotal)}</span>}>
                Faturamento da semana
              </SectionTitle>
              {loading ? (
                <Skeleton className="h-44" />
              ) : (
                <div className="flex items-end gap-3 flex-1 min-h-[176px]" role="img" aria-label={`Faturamento dos últimos 7 dias: ${formatCurrency(weekTotal)}`}>
                  {weekBars.map((w) => (
                    <div key={w.date} className="flex-1 h-full flex flex-col justify-end items-center gap-1.5 min-w-0" title={`${formatDate(w.date, 'dd/MM')} · ${formatCurrency(w.revenue)}`}>
                      <div
                        className={cn('w-full rounded-lg', w.date === today ? 'bg-primary-500' : 'bg-primary-500/40')}
                        style={{ height: `${Math.max(3, (w.revenue / weekMax) * 100)}%` }}
                      />
                      <span className={cn('text-[11px] capitalize', w.date === today ? 'text-fg font-semibold' : 'text-fg-muted')}>{w.label}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          <Card className={isAdmin ? '' : 'xl:col-span-3'}>
            <SectionTitle
              action={
                <button
                  type="button"
                  onClick={() => navigate('/bookings')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-fg-muted hover:text-fg"
                >
                  Ver todos <ArrowRight size={12} />
                </button>
              }
            >
              Próximos horários
            </SectionTitle>
            {loading ? (
              <div className="flex flex-col gap-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}</div>
            ) : arriving.length === 0 ? (
              <p className="text-sm text-fg-muted text-center py-6">Nenhuma reserva chegando hoje.</p>
            ) : (
              <div className="flex flex-col divide-y divide-border">
                {arriving.map((b) => {
                  const diff = toMin(b.startTime) - nowMin
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => navigate('/bookings')}
                      className="flex items-center gap-3 py-2.5 text-left first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-fg truncate">{b.startTime} · {b.court?.name ?? '—'}</p>
                        <p className="text-xs text-fg-muted truncate">
                          {b.customerName} · {SOURCE_LABEL[b.source]} · {diff < 60 ? `em ${diff} min` : `em ${Math.floor(diff / 60)}h${String(diff % 60).padStart(2, '0')}`}
                        </p>
                      </div>
                      {isPaid(b)
                        ? <Badge label="Pago" status="PAID" />
                        : <Badge label="Aguardando" status="PENDING" />}
                    </button>
                  )
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Ocupação por quadra + Avisos */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <Card className="xl:col-span-2">
            <SectionTitle action={<span className="text-xs text-fg-muted">Hoje</span>}>Ocupação por quadra</SectionTitle>
            {loading ? (
              <Skeleton className="h-28" />
            ) : courtOccupancy.length === 0 ? (
              <p className="text-sm text-fg-muted text-center py-4">Nenhuma quadra ativa</p>
            ) : (
              <div className="flex flex-col gap-3">
                {courtOccupancy.map((c) => (
                  <div key={c.id} className="grid grid-cols-[minmax(0,140px)_1fr_44px] sm:grid-cols-[minmax(0,180px)_1fr_44px] items-center gap-3">
                    <span className="text-sm text-fg truncate">{c.name}</span>
                    <div className="h-2 rounded-full bg-surface-hover overflow-hidden">
                      <div className="h-full rounded-full bg-primary-500" style={{ width: `${c.pct}%` }} />
                    </div>
                    <span className="text-sm text-fg text-right tabular-nums">{c.pct}%</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <SectionTitle
              action={!loading && attentionTotal > 0 ? <Badge label={String(attentionTotal)} variant="red" /> : undefined}
            >
              Avisos
            </SectionTitle>
            {loading ? (
              <div className="flex flex-col gap-2">{[0, 1].map((i) => <Skeleton key={i} className="h-12" />)}</div>
            ) : attention.length === 0 ? (
              <p className="text-sm text-fg-muted text-center py-6">Tudo em dia por aqui.</p>
            ) : (
              <div className="flex flex-col divide-y divide-border">
                {attention.slice(0, 4).map((a) => (
                  <div key={a.key} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                    <span className={cn('w-8 h-8 rounded-full flex items-center justify-center shrink-0', a.tone)}>
                      <a.icon size={15} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-fg truncate">{a.title}</p>
                      <p className="text-xs text-fg-muted truncate">{a.sub}</p>
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => navigate(a.to)}>{a.action}</Button>
                  </div>
                ))}
                {attentionTotal > 4 && (
                  <p className="text-xs text-fg-muted text-center pt-2.5">+{attentionTotal - 4} outros itens</p>
                )}
              </div>
            )}
          </Card>
        </div>

        {/* Quadras agora */}
        <section>
          <SectionTitle>Quadras agora</SectionTitle>
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {[0, 1, 2].map((i) => <Skeleton key={i} className="h-32" />)}
            </div>
          ) : courts.length === 0 ? (
            <Card><p className="text-sm text-fg-muted text-center py-4">Nenhuma quadra ativa</p></Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {courts.map((c) => {
                const b = live(c.id)
                const next = nextAfterNow(c.id)
                if (b) {
                  const start = toMin(b.startTime)
                  const end = toMin(b.endTime)
                  const pct = Math.min(100, Math.max(0, ((nowMin - start) / (end - start)) * 100))
                  return (
                    <Card key={c.id} className="p-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold italic text-fg truncate">{c.name}</p>
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold italic text-primary-500 shrink-0">
                          <span className="w-2 h-2 rounded-full bg-primary-500 animate-pulse" /> Em jogo
                        </span>
                      </div>
                      <p className="text-sm text-fg mt-2 truncate">{b.customerName}</p>
                      <p className="text-xs text-fg-muted">{b.startTime}–{b.endTime} · {SOURCE_LABEL[b.source]}</p>
                      <div className="h-1.5 rounded-full bg-surface-hover mt-3 overflow-hidden">
                        <div className="h-full rounded-full bg-primary-500" style={{ width: `${pct}%` }} />
                      </div>
                      <p className="text-xs text-fg-muted mt-1.5">termina em {end - nowMin} min</p>
                    </Card>
                  )
                }
                const freeFrom = Math.max(nowMin, DAY_START)
                const slotStart = Math.ceil(freeFrom / 30) * 30
                return (
                  <Card key={c.id} className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold italic text-fg truncate">{c.name}</p>
                      <Badge label="Livre" variant="green" />
                    </div>
                    <p className="text-sm text-fg mt-2">
                      {next ? `Livre até ${next.startTime}` : 'Livre o resto do dia'}
                    </p>
                    <p className="text-xs text-fg-muted">{c.type}</p>
                    {slotStart < DAY_END && (!next || slotStart < toMin(next.startTime)) && (
                      <Button size="sm" className="mt-3" onClick={() => navigate('/bookings')}>
                        Reservar {fmtMin(slotStart)}
                      </Button>
                    )}
                  </Card>
                )
              })}
            </div>
          )}
        </section>

        {/* Linha do dia */}
        <Card>
          <SectionTitle
            action={
              <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-xs text-fg-muted">
                {(Object.keys(SOURCE_LABEL) as BookingSource[]).map((s) => (
                  <span key={s} className="inline-flex items-center gap-1.5">
                    <span className={cn('w-2.5 h-2.5 rounded-sm', SOURCE_DOT[s])} /> {SOURCE_LABEL[s]}
                  </span>
                ))}
              </div>
            }
          >
            Linha do dia
          </SectionTitle>
          {loading ? (
            <Skeleton className="h-40" />
          ) : courts.length === 0 ? (
            <p className="text-sm text-fg-muted text-center py-6">Sem quadras para exibir</p>
          ) : (
            <div className="overflow-x-auto">
              <div className="min-w-[760px]">
                <div className="flex">
                  <div className="w-28 shrink-0 sticky left-0 z-10 bg-surface" />
                  <div className="relative flex-1 h-5">
                    {hours.map((h, i) => (
                      <span
                        key={h}
                        // O 1º rótulo fica em left:0 colado na coluna sticky das quadras (z-10):
                        // sem o translate pra não ficar metade escondido atrás dela.
                        className={`absolute text-[11px] text-fg-muted ${i === 0 ? '' : '-translate-x-1/2'}`}
                        style={{ left: `${((h * 60 - DAY_START) / DAY_SPAN) * 100}%` }}
                      >
                        {String(h).padStart(2, '0')}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="relative">
                  {courts.map((c) => (
                    <div key={c.id} className="flex items-center border-t border-border">
                      <div className="w-28 shrink-0 pr-2 sticky left-0 z-10 bg-surface self-stretch flex items-center min-w-0"><span className="text-sm font-semibold italic text-fg truncate">{c.name}</span></div>
                      <div className="relative flex-1 h-12">
                        {hours.map((h) => (
                          <span
                            key={h}
                            className="absolute top-0 bottom-0 border-l border-border"
                            style={{ left: `${((h * 60 - DAY_START) / DAY_SPAN) * 100}%` }}
                          />
                        ))}
                        {active.filter((b) => b.courtId === c.id).map((b) => {
                          const s = Math.max(toMin(b.startTime), DAY_START)
                          const e = Math.min(toMin(b.endTime), DAY_END)
                          if (e <= s) return null
                          return (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => navigate('/bookings')}
                              title={`${b.customerName} · ${b.startTime}–${b.endTime} · ${SOURCE_LABEL[b.source]}`}
                              className={cn(
                                'absolute top-1.5 bottom-1.5 rounded-lg px-2 text-left overflow-hidden transition-colors hover:brightness-95',
                                SOURCE_BLOCK[b.source],
                              )}
                              style={{
                                left: `${((s - DAY_START) / DAY_SPAN) * 100}%`,
                                width: `${((e - s) / DAY_SPAN) * 100}%`,
                              }}
                            >
                              <span className="block text-[11px] font-semibold truncate">{b.customerName}</span>
                              <span className="block text-[10px] opacity-80 truncate">{b.startTime}–{b.endTime}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                  {showNow && (
                    <div className="absolute top-0 bottom-0 left-28 right-0 pointer-events-none">
                      <div className="absolute top-0 bottom-0 w-0.5 bg-primary-500" style={{ left: `${nowPct}%` }}>
                        <span className="absolute -top-1 -left-[3px] w-2 h-2 rounded-full bg-primary-500" />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </Card>

        {!loading && active.length === 0 && (
          <p className="text-xs text-fg-muted flex items-center gap-1.5 justify-center">
            <CalendarClock size={14} /> Nenhuma reserva para hoje ainda.
          </p>
        )}
      </div>
    </Layout>
  )
}

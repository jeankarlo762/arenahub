import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Layout } from '../../components/layout/Layout'
import { Card } from '../../components/ui/Card'
import { AnimatedNumber } from '../../components/ui/AnimatedNumber'
import { useLiveRefresh } from '../../hooks/useLiveRefresh'
import { Badge } from '../../components/ui/Badge'
import {
  CalendarDays, CalendarPlus, MapPin, Trophy, AlertTriangle, ReceiptText,
  Crown, DollarSign, Clock, TrendingUp, TrendingDown,
} from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import * as bookingsApi from '../../api/bookings.api'
import * as financialApi from '../../api/financial.api'
import * as courtsApi from '../../api/courts.api'
import * as tournamentsApi from '../../api/tournaments.api'
import * as barApi from '../../api/bar.api'
import * as rentalsApi from '../../api/rentals.api'
import type { OverduePayment } from '../../api/rentals.api'
import type { Booking } from '../../types/booking'
import type { BarOrder } from '../../types/bar'
import type { FinancialSummary, DailyRevenue } from '../../types/financial'
import { formatCurrency, BOOKING_STATUS_LABELS } from '../../utils/format'
import { formatDate, toInputDate } from '../../utils/date'
import { useAuthStore } from '../../store/auth.store'
import { useUIStore } from '../../store/ui.store'
import toast from 'react-hot-toast'

// ── Helpers ───────────────────────────────────────────────────────────────────

function SkeletonCard() {
  return (
    <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-4 animate-pulse">
      <div className="flex items-center gap-4">
        <div className="w-10 h-10 bg-gray-200 dark:bg-gray-700 rounded-xl shrink-0" />
        <div className="flex-1">
          <div className="h-3 bg-gray-200 dark:bg-gray-700 rounded w-24 mb-2" />
          <div className="h-6 bg-gray-200 dark:bg-gray-700 rounded w-16" />
        </div>
      </div>
    </div>
  )
}

function SkeletonRows({ n = 3 }: { n?: number }) {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className="h-14 bg-gray-100 dark:bg-gray-800 rounded-lg animate-pulse" />
      ))}
    </div>
  )
}

function isUrgent(b: Booking, today: string): boolean {
  if (b.date !== today || b.status === 'CANCELLED' || b.status === 'COMPLETED') return false
  const now = new Date()
  const [h, m] = b.startTime.split(':').map(Number)
  const start = new Date()
  start.setHours(h, m, 0, 0)
  const diff = start.getTime() - now.getTime()
  return diff > 0 && diff <= 2 * 60 * 60 * 1000
}

function MoMBadge({ current, previous }: { current: number; previous: number }) {
  if (!previous) return null
  const pct = Math.round(((current - previous) / previous) * 100)
  const up = pct >= 0
  return (
    <span className={`flex items-center gap-0.5 text-xs font-medium mt-0.5 ${up ? 'text-green-600 dark:text-green-400' : 'text-red-500 dark:text-red-400'}`}>
      {up ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
      {up ? '+' : ''}{pct}% vs mês ant.
    </span>
  )
}

function RefreshBar({ loading, lastUpdated }: { loading: boolean; lastUpdated: Date | null }) {
  return (
    <div className="flex items-center justify-end gap-2 text-xs text-fg-muted">
      {lastUpdated && !loading && (
        <span className="flex items-center gap-2" title="Os números se atualizam sozinhos a cada minuto">
          <span className="live-dot" aria-hidden />
          Ao vivo · atualizado às {lastUpdated.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
        </span>
      )}
    </div>
  )
}

function BookingRow({ b, today }: { b: Booking; today: string }) {
  const urgent = isUrgent(b, today)
  return (
    <div className={`flex items-center justify-between p-3 rounded-lg text-sm gap-2 ${
      urgent
        ? 'bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700'
        : 'bg-gray-50 dark:bg-gray-800'
    }`}>
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          {urgent && <Clock size={12} className="text-amber-500 shrink-0" />}
          <p className="font-medium text-gray-900 dark:text-gray-100 truncate">{b.customerName}</p>
        </div>
        <p className="text-gray-500 dark:text-gray-400 text-xs">{b.court?.name ?? '—'} · {b.startTime}–{b.endTime}</p>
      </div>
      <Badge label={BOOKING_STATUS_LABELS[b.status]} status={b.status} />
    </div>
  )
}

// ── Operator dashboard ────────────────────────────────────────────────────────

function OperatorDashboard() {
  const today = useMemo(() => toInputDate(new Date()), [])
  const [todayBookings, setTodayBookings] = useState<Booking[]>([])
  const [activeCourts, setActiveCourts] = useState(0)
  const [upcomingTournaments, setUpcomingTournaments] = useState(0)
  const [loading, setLoading] = useState(true)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)

  const load = useCallback((silent = false) => {
    if (!silent) setLoading(true)
    Promise.all([
      bookingsApi.listBookings({ date: today }),
      courtsApi.listCourts({ active: true }),
      tournamentsApi.listTournaments(),
    ])
      .then(([bookings, courts, tournaments]) => {
        setTodayBookings(bookings)
        setActiveCourts(courts.length)
        setUpcomingTournaments(
          tournaments.filter((t) => t.status === 'OPEN' || t.status === 'IN_PROGRESS').length,
        )
        setLastUpdated(new Date())
      })
      .catch(() => { if (!silent) toast.error('Erro ao carregar dados do dashboard') })
      .finally(() => setLoading(false))
  }, [today])

  useEffect(() => { load() }, [load])
  // Atualiza sozinho a cada minuto e ao voltar pra aba, sem piscar a tela.
  useLiveRefresh(() => load(true), { interval: 60_000 })

  const metrics = [
    { label: 'Agendamentos Hoje', value: todayBookings.length, icon: CalendarDays, color: 'text-orange-600 dark:text-orange-400', bg: 'bg-orange-50 dark:bg-orange-900/20' },
    { label: 'Quadras Ativas', value: activeCourts, icon: MapPin, color: 'text-purple-600 dark:text-purple-400', bg: 'bg-purple-50 dark:bg-purple-900/20' },
    { label: 'Torneios Ativos', value: upcomingTournaments, icon: Trophy, color: 'text-orange-600 dark:text-orange-400', bg: 'bg-orange-50 dark:bg-orange-900/20' },
  ]

  return (
    <div className="flex flex-col gap-6">
      <RefreshBar loading={loading} lastUpdated={lastUpdated} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {loading
          ? [0, 1, 2].map((i) => <SkeletonCard key={i} />)
          : metrics.map((m) => (
            <Card key={m.label} className="card-hover">
              <div className="flex items-center gap-3 sm:gap-4">
                <div className={`${m.bg} ${m.color} rounded-xl p-2 sm:p-3 shrink-0`}>
                  <m.icon size={20} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium leading-tight text-fg-muted sm:text-sm">{m.label}</p>
                  <p className="text-2xl font-black italic tabular-nums tracking-tight text-fg sm:text-3xl"><AnimatedNumber value={m.value} /></p>
                </div>
              </div>
            </Card>
          ))}
      </div>

      <Card>
        <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100 mb-4">Agendamentos Hoje</h2>
        {loading ? (
          <SkeletonRows />
        ) : todayBookings.length === 0 ? (
          <p className="text-sm text-gray-400 dark:text-gray-500 text-center py-8">Nenhum agendamento hoje</p>
        ) : (
          <div className="flex flex-col gap-2 max-h-80 overflow-y-auto">
            {todayBookings.map((b) => <BookingRow key={b.id} b={b} today={today} />)}
          </div>
        )}
      </Card>
    </div>
  )
}

// ── Admin dashboard ───────────────────────────────────────────────────────────

function AdminDashboard() {
  const today = useMemo(() => toInputDate(new Date()), [])
  const tomorrow = useMemo(() => {
    const d = new Date()
    d.setDate(d.getDate() + 1)
    return toInputDate(d)
  }, [])
  const navigate = useNavigate()
  const { darkMode } = useUIStore()

  const monthStart = useMemo(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
  }, [])

  const [prevMonthStart, prevMonthEnd] = useMemo(() => {
    const s = new Date()
    s.setDate(1)
    s.setMonth(s.getMonth() - 1)
    const e = new Date()
    e.setDate(0)
    return [
      `${s.getFullYear()}-${String(s.getMonth() + 1).padStart(2, '0')}-01`,
      toInputDate(e),
    ]
  }, [])

  const pendingPaymentsSince = useMemo(() => {
    const d = new Date()
    d.setDate(d.getDate() - 90)
    return toInputDate(d)
  }, [])

  const [todayBookings, setTodayBookings] = useState<Booking[]>([])
  const [tomorrowBookings, setTomorrowBookings] = useState<Booking[]>([])
  const [newBookingsToday, setNewBookingsToday] = useState<Booking[]>([])
  const [summary, setSummary] = useState<FinancialSummary | null>(null)
  const [prevSummary, setPrevSummary] = useState<FinancialSummary | null>(null)
  const [dailyRevenue, setDailyRevenue] = useState<DailyRevenue[]>([])
  const [activeCourts, setActiveCourts] = useState(0)
  const [upcomingTournaments, setUpcomingTournaments] = useState(0)
  const [loading, setLoading] = useState(true)
  const [pendingBookings, setPendingBookings] = useState<Booking[]>([])
  const [openOrders, setOpenOrders] = useState<BarOrder[]>([])
  const [topClients, setTopClients] = useState<{ customerName: string; total: number; orderCount: number }[]>([])
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [overduePayments, setOverduePayments] = useState<OverduePayment[]>([])

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const [
        bookingsRes, finRes, dailyRes, courtsRes, tournamentsRes,
        confirmedRes, ordersRes, topRes, prevFinRes, tomorrowRes, overdueRes, newTodayRes,
      ] = await Promise.allSettled([
        bookingsApi.listBookings({ date: today }),
        financialApi.getSummary({ startDate: monthStart }),
        financialApi.getDailyRevenue({ days: 7 }),
        courtsApi.listCourts({ active: true }),
        tournamentsApi.listTournaments(),
        bookingsApi.listBookings({ status: 'CONFIRMED', startDate: pendingPaymentsSince }),
        barApi.listOrders('OPEN'),
        barApi.getTopClients(),
        financialApi.getSummary({ startDate: prevMonthStart, endDate: prevMonthEnd }),
        bookingsApi.listBookings({ date: tomorrow }),
        rentalsApi.getOverduePayments(),
        // Reservas criadas hoje (independente da data do jogo).
        bookingsApi.listBookings({ createdDate: today }),
      ])

      const get = <T,>(r: PromiseSettledResult<T>, fallback: T): T =>
        r.status === 'fulfilled' ? r.value : fallback

      setTodayBookings(get(bookingsRes, []))
      setSummary(get(finRes, null))
      setDailyRevenue(get(dailyRes, []))
      setActiveCourts(get(courtsRes, []).length)
      setUpcomingTournaments(
        get(tournamentsRes, []).filter((t) => t.status === 'OPEN' || t.status === 'IN_PROGRESS').length,
      )
      const confirmed = get(confirmedRes, [])
      setPendingBookings(confirmed.filter((b) => !b.payment || b.payment.status === 'PENDING').slice(0, 5))
      setOpenOrders(get(ordersRes, []))
      setTopClients(get(topRes, []) as { customerName: string; total: number; orderCount: number }[])
      setPrevSummary(get(prevFinRes, null))
      setTomorrowBookings(get(tomorrowRes, []))
      setOverduePayments(get(overdueRes, []))
      // Mensalista não conta: a agenda dele é gerada automaticamente, ninguém agendou.
      setNewBookingsToday(get(newTodayRes, []).filter((b) => b.status !== 'CANCELLED' && b.source !== 'RENTAL'))
      setLastUpdated(new Date())
    } catch {
      if (!silent) toast.error('Erro ao carregar dados do dashboard')
    } finally {
      setLoading(false)
    }
  }, [today, tomorrow, monthStart, prevMonthStart, prevMonthEnd, pendingPaymentsSince])

  useEffect(() => { load() }, [load])
  // Atualiza sozinho a cada minuto e ao voltar pra aba, sem piscar a tela.
  useLiveRefresh(() => load(true), { interval: 60_000 })

  const chartColor = '#B80000'
  const chartGrid  = darkMode ? '#374151' : '#f0f0f0'
  const chartTick  = darkMode ? '#9ca3af' : '#6b7280'

  return (
    <div className="flex flex-col gap-6">
      <RefreshBar loading={loading} lastUpdated={lastUpdated} />

      {/* Alerts strip — comandas em aberto */}
      {!loading && openOrders.length > 0 && (
        <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 rounded-xl flex-wrap">
          <div className="flex items-center gap-1.5 shrink-0">
            <AlertTriangle size={14} className="text-amber-500" />
            <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">Comandas em aberto:</span>
          </div>
          <div className="flex gap-1.5 flex-wrap flex-1 min-w-0">
            {openOrders.slice(0, 6).map((o) => (
              <button
                key={o.id}
                onClick={() => navigate('/comandas')}
                className="flex items-center gap-1 px-2 py-0.5 bg-amber-100 dark:bg-amber-900/30 hover:bg-amber-200 dark:hover:bg-amber-800/40 border border-amber-300 dark:border-amber-600 rounded-full text-xs font-medium text-amber-800 dark:text-amber-300 transition-colors whitespace-nowrap"
              >
                <ReceiptText size={11} />
                #{o.number} {o.customerName}
              </button>
            ))}
            {openOrders.length > 6 && (
              <button
                onClick={() => navigate('/comandas')}
                className="px-2 py-0.5 bg-amber-100 dark:bg-amber-900/30 hover:bg-amber-200 dark:hover:bg-amber-800/40 border border-amber-300 dark:border-amber-600 rounded-full text-xs text-amber-700 dark:text-amber-400 transition-colors"
              >
                +{openOrders.length - 6} mais
              </button>
            )}
          </div>
        </div>
      )}

      {/* Overdue rental payments */}
      {!loading && overduePayments.length > 0 && (
        <div className="flex items-center gap-2 px-3 py-2 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700 rounded-xl flex-wrap">
          <div className="flex items-center gap-1.5 shrink-0">
            <AlertTriangle size={14} className="text-red-500" />
            <span className="text-xs font-semibold text-red-700 dark:text-red-400">
              {overduePayments.length} mensalidade{overduePayments.length > 1 ? 's' : ''} em atraso:
            </span>
          </div>
          <div className="flex gap-1.5 flex-wrap flex-1 min-w-0">
            {overduePayments.slice(0, 5).map((p) => (
              <button
                key={p.id}
                onClick={() => navigate('/rentals')}
                className="flex items-center gap-1 px-2 py-0.5 bg-red-100 dark:bg-red-900/30 hover:bg-red-200 dark:hover:bg-red-800/40 border border-red-300 dark:border-red-600 rounded-full text-xs font-medium text-red-800 dark:text-red-300 transition-colors whitespace-nowrap"
              >
                {p.rental.clientName} — {new Date(p.dueDate).toLocaleDateString('pt-BR')}
              </button>
            ))}
            {overduePayments.length > 5 && (
              <button
                onClick={() => navigate('/rentals')}
                className="px-2 py-0.5 bg-red-100 dark:bg-red-900/30 hover:bg-red-200 dark:hover:bg-red-800/40 border border-red-300 dark:border-red-600 rounded-full text-xs text-red-700 dark:text-red-400 transition-colors"
              >
                +{overduePayments.length - 5} mais
              </button>
            )}
          </div>
        </div>
      )}

      {/* Metric cards */}
      <div className="grid grid-cols-2 xl:grid-cols-5 gap-4">
        {loading ? (
          [0, 1, 2, 3, 4].map((i) => <SkeletonCard key={i} />)
        ) : (
          <>
            <Card className="card-hover">
              <div className="flex flex-col items-start gap-3">
                <div className="bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400 rounded-xl p-2 sm:p-3 shrink-0">
                  <CalendarDays size={20} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium leading-tight text-fg-muted sm:text-sm">Agendamentos Hoje</p>
                  <p className="text-2xl font-black italic tabular-nums tracking-tight text-fg sm:text-3xl"><AnimatedNumber value={todayBookings.length} /></p>
                </div>
              </div>
            </Card>

            <Card className="card-hover">
              <button type="button" onClick={() => navigate('/bookings')} className="flex w-full flex-col items-start gap-3 text-left not-italic">
                <div className="bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 rounded-xl p-2 sm:p-3 shrink-0">
                  <CalendarPlus size={20} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium leading-tight text-fg-muted sm:text-sm">Novos agendamentos hoje</p>
                  <p className="text-2xl font-black italic tabular-nums tracking-tight text-fg sm:text-3xl"><AnimatedNumber value={newBookingsToday.length} /></p>
                  <p className="text-[11px] text-gray-400 dark:text-gray-500 truncate">
                    {newBookingsToday.filter((b) => b.source === 'PUBLIC').length} online · {newBookingsToday.filter((b) => b.source !== 'PUBLIC').length} manual
                  </p>
                </div>
              </button>
            </Card>

            <Card className="card-hover">
              <div className="flex flex-col items-start gap-3">
                <div className="bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400 rounded-xl p-2 sm:p-3 shrink-0">
                  <DollarSign size={20} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium leading-tight text-fg-muted sm:text-sm">Receita do Mês</p>
                  <p className="text-2xl font-black italic tabular-nums tracking-tight text-fg sm:text-3xl"><AnimatedNumber value={summary?.received ?? 0} format={formatCurrency} /></p>
                  {summary && prevSummary && (
                    <MoMBadge current={summary.received} previous={prevSummary.received} />
                  )}
                </div>
              </div>
            </Card>

            <Card className="card-hover">
              <div className="flex flex-col items-start gap-3">
                <div className="bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 rounded-xl p-2 sm:p-3 shrink-0">
                  <MapPin size={20} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium leading-tight text-fg-muted sm:text-sm">Quadras Ativas</p>
                  <p className="text-2xl font-black italic tabular-nums tracking-tight text-fg sm:text-3xl"><AnimatedNumber value={activeCourts} /></p>
                </div>
              </div>
            </Card>

            <Card className="card-hover">
              <div className="flex flex-col items-start gap-3">
                <div className="bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400 rounded-xl p-2 sm:p-3 shrink-0">
                  <Trophy size={20} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium leading-tight text-fg-muted sm:text-sm">Torneios Ativos</p>
                  <p className="text-2xl font-black italic tabular-nums tracking-tight text-fg sm:text-3xl"><AnimatedNumber value={upcomingTournaments} /></p>
                </div>
              </div>
            </Card>
          </>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Revenue chart */}
        <Card>
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100 mb-4">Receita — Últimos 7 dias</h2>
          {loading ? (
            <div className="h-[200px] bg-gray-100 dark:bg-gray-800 rounded-lg animate-pulse" />
          ) : dailyRevenue.length === 0 ? (
            <p className="text-sm text-gray-400 dark:text-gray-500 text-center py-16">Sem dados de receita</p>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={dailyRevenue}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chartGrid} />
                <XAxis dataKey="date" tickFormatter={(d) => formatDate(d, 'dd/MM')} tick={{ fontSize: 11, fill: chartTick }} />
                <YAxis tickFormatter={(v) => `R$${v}`} tick={{ fontSize: 11, fill: chartTick }} width={55} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: darkMode ? '#1f2937' : '#fff',
                    border: `1px solid ${darkMode ? '#374151' : '#e5e7eb'}`,
                    borderRadius: 8,
                    color: darkMode ? '#f3f4f6' : '#111827',
                  }}
                  formatter={(v) => [formatCurrency(Number(v)), 'Receita']}
                  labelFormatter={(l) => formatDate(l as string)}
                />
                <Bar dataKey="revenue" fill={chartColor} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>

        {/* Today's bookings */}
        <Card>
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100 mb-4">Agendamentos Hoje</h2>
          {loading ? (
            <SkeletonRows />
          ) : todayBookings.length === 0 ? (
            <p className="text-sm text-gray-400 dark:text-gray-500 text-center py-8">Nenhum agendamento hoje</p>
          ) : (
            <div className="flex flex-col gap-2 max-h-52 overflow-y-auto">
              {todayBookings.map((b) => <BookingRow key={b.id} b={b} today={today} />)}
            </div>
          )}
        </Card>
      </div>

      {/* Tomorrow's bookings */}
      {(loading || tomorrowBookings.length > 0) && (
        <Card>
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100 mb-4">
            Agendamentos Amanhã
            {!loading && (
              <span className="ml-2 px-2 py-0.5 bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 text-xs font-medium rounded-full">
                {tomorrowBookings.length}
              </span>
            )}
          </h2>
          {loading ? (
            <SkeletonRows n={2} />
          ) : (
            <div className="flex flex-col gap-2 max-h-52 overflow-y-auto">
              {tomorrowBookings.map((b) => (
                <div key={b.id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800 rounded-lg text-sm gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900 dark:text-gray-100 truncate">{b.customerName}</p>
                    <p className="text-gray-500 dark:text-gray-400 text-xs">{b.court?.name ?? '—'} · {b.startTime}–{b.endTime}</p>
                  </div>
                  <Badge label={BOOKING_STATUS_LABELS[b.status]} status={b.status} />
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Top clients */}
      {!loading && topClients.length > 0 && (
        <Card>
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100 mb-4 flex items-center gap-2">
            <Crown size={16} className="text-orange-500" /> Top Clientes — Consumo no Bar
          </h2>
          <div className="flex flex-col gap-1">
            {topClients.slice(0, 8).map((c, i) => (
              <div key={c.customerName} className="flex items-center gap-3 py-2 border-b border-gray-50 dark:border-gray-700/50 last:border-0">
                <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                  i === 0 ? 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400'
                  : i === 1 ? 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                  : i === 2 ? 'bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400'
                  : 'bg-gray-50 dark:bg-gray-800 text-gray-400 dark:text-gray-500'
                }`}>
                  {i + 1}
                </span>
                <p className="flex-1 text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{c.customerName}</p>
                <p className="text-xs text-gray-400 dark:text-gray-500 shrink-0">{c.orderCount} comanda{c.orderCount !== 1 ? 's' : ''}</p>
                <p className="text-sm font-semibold text-green-700 dark:text-green-400 shrink-0">{formatCurrency(c.total)}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Pending payments */}
      <Card>
        <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100 mb-4">Pendentes de Pagamento</h2>
        {loading ? (
          <SkeletonRows n={2} />
        ) : pendingBookings.length === 0 ? (
          <p className="text-sm text-gray-400 dark:text-gray-500 text-center py-4">Nenhum pagamento pendente</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-gray-500 dark:text-gray-400 uppercase">
                  <th className="pb-2 pr-4 whitespace-nowrap">Cliente</th>
                  <th className="pb-2 pr-4 whitespace-nowrap">Quadra</th>
                  <th className="pb-2 pr-4 whitespace-nowrap hidden sm:table-cell">Data</th>
                  <th className="pb-2 pr-4 whitespace-nowrap hidden sm:table-cell">Horário</th>
                  <th className="pb-2 whitespace-nowrap">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                {pendingBookings.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2 pr-4 font-medium text-gray-900 dark:text-gray-100">{b.customerName}</td>
                    <td className="py-2 pr-4 text-gray-600 dark:text-gray-400">{b.court?.name ?? '—'}</td>
                    <td className="py-2 pr-4 text-gray-600 dark:text-gray-400 hidden sm:table-cell">{formatDate(b.date)}</td>
                    <td className="py-2 pr-4 text-gray-600 dark:text-gray-400 hidden sm:table-cell">{b.startTime}–{b.endTime}</td>
                    <td className="py-2 font-medium text-gray-900 dark:text-gray-100">{formatCurrency(Number(b.totalPrice))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}

// ── Main export ───────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const { user } = useAuthStore()
  const isAdmin = user?.role === 'ADMIN'

  return (
    <Layout title="Dashboard">
      {isAdmin ? <AdminDashboard /> : <OperatorDashboard />}
    </Layout>
  )
}

import { useState, useEffect, useCallback, useRef } from 'react'
import { Plus, CalendarDays, Search, History, Download, Globe, Medal, Trophy, Flame, Ticket, ArrowRightLeft, MoreVertical, Eye, Receipt, XCircle } from 'lucide-react'
import toast from 'react-hot-toast'
import { useLiveRefresh } from '../../hooks/useLiveRefresh'
import { Layout } from '../../components/layout/Layout'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Table } from '../../components/ui/Table'
import { EmptyState } from '../../components/ui/EmptyState'
import { DatePicker } from '../../components/ui/DatePicker'
import { Select } from '../../components/ui/Select'
import { Spinner } from '../../components/ui/Spinner'
import { Card } from '../../components/ui/Card'
import { ScrollX } from '../../components/ui/ScrollX'
import { BookingForm } from './BookingForm'
import { AdHocBookingForm } from './AdHocBookingForm'
import { BookingDetail } from './BookingDetail'
import { BookingsCalendar } from './BookingsCalendar'
import { BookingsDayBoard } from './BookingsDayBoard'
import { TransferBookingModal } from './TransferBookingModal'
import { OrderDetail } from '../Bar/OrderDetail'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { errMsg } from '../../utils/apiError'
import { RainIndicator } from '../../components/RainIndicator'
import { useRainForecast } from '../../hooks/useRainForecast'
import type { Booking } from '../../types/booking'
import type { Court } from '../../types/court'
import * as bookingsApi from '../../api/bookings.api'
import type { BookingStats } from '../../api/bookings.api'
import * as courtsApi from '../../api/courts.api'
import * as marketingApi from '../../api/marketing.api'
import type { Coupon } from '../../types/marketing'
import { formatCurrency, BOOKING_STATUS_LABELS, displayPhone } from '../../utils/format'
import { formatDate, toInputDate } from '../../utils/date'
import { useAuthStore } from '../../store/auth.store'
import { MoneyInput } from '../../components/ui/MoneyInput'

type ViewMode = 'day' | 'week' | 'month' | 'list' | 'history' | 'report'

const VIEW_TABS: { mode: ViewMode; label: string }[] = [
  { mode: 'day', label: 'Dia' },
  { mode: 'week', label: 'Semana' },
  { mode: 'month', label: 'Mês' },
  { mode: 'list', label: 'Lista' },
  { mode: 'history', label: 'Histórico' },
  { mode: 'report', label: 'Relatório' },
]

function shiftDay(date: string, days: number): string {
  const d = new Date(date + 'T12:00:00')
  d.setDate(d.getDate() + days)
  return toInputDate(d)
}

function sanitizeCSVCell(value: string): string {
  return /^[=+\-@]/.test(value) ? `'${value}` : value
}

function exportHistoryCSV(bookings: Booking[]) {
  const rows = [
    ['Data', 'Quadra', 'Cliente', 'Telefone', 'Início', 'Fim', 'Valor', 'Pagamento'],
    ...bookings.map((b) => [
      b.date,
      b.court?.name ?? '',
      b.customerName,
      displayPhone(b.customerPhone),
      b.startTime,
      b.endTime,
      formatCurrency(b.totalPrice),
      b.payment?.status === 'PAID' ? 'Pago' : 'Pendente',
    ]),
  ]
  const csv = rows.map((r) => r.map((v) => `"${sanitizeCSVCell(String(v)).replace(/"/g, '""')}"`).join(',')).join('\n')
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `historico-agendamentos.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export default function BookingsPage() {
  const { user } = useAuthStore()
  const isAdmin = user?.role === 'ADMIN'
  const [viewMode, setViewMode] = useState<ViewMode>('day')
  // Agenda do dia (visual Pulso): dia mostrado, horário pré-escolhido ao clicar num livre e gatilho de recarga.
  const todayDate = toInputDate(new Date())
  const [dayDate, setDayDate] = useState(todayDate)
  const [preSelect, setPreSelect] = useState<{ courtId: string; date: string; startTimes: string[] } | undefined>(undefined)
  const [boardKey, setBoardKey] = useState(0)
  const [adHocOpen, setAdHocOpen] = useState(false)
  const [bookings, setBookings] = useState<Booking[]>([])
  const [courts, setCourts] = useState<Court[]>([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [detailOpen, setDetailOpen] = useState(false)
  const [selected, setSelected] = useState<Booking | null>(null)
  const [transferTarget, setTransferTarget] = useState<Booking | null>(null)
  const rainForecast = useRainForecast()

  // List filters — filterCreatedDate: when the booking was registered (createdAt)
  const [filterCreatedDate, setFilterCreatedDate] = useState('')
  const [filterCourt, setFilterCourt] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [filterCustomer, setFilterCustomer] = useState('')
  const [debouncedFilterCustomer, setDebouncedFilterCustomer] = useState('')
  const [filterSource, setFilterSource] = useState<'' | 'MANUAL' | 'PUBLIC' | 'RENTAL'>('')
  // '' = todos · '__any__' = qualquer cupom · '__none__' = sem cupom · outro = código exato
  const [filterCoupon, setFilterCoupon] = useState('')
  const [coupons, setCoupons] = useState<Coupon[]>([])
  // Lista sempre pela data do agendamento, da mais recente para a mais distante.
  const sort = 'desc' as const
  // Menu de ações (⋮) da linha: posição fixa, para não ser cortado pela rolagem da tabela.
  const [menu, setMenu] = useState<{ booking: Booking; top: number; right: number } | null>(null)
  const [viewOrderId, setViewOrderId] = useState<string | null>(null)
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null)
  const [actionBusy, setActionBusy] = useState(false)
  const filterCustomerDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // History filters
  const [historySearch, setHistorySearch] = useState('')
  const [debouncedHistorySearch, setDebouncedHistorySearch] = useState('')
  const historySearchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [historyCourt, setHistoryCourt] = useState('')
  const [historyStartDate, setHistoryStartDate] = useState('')
  const [historyEndDate, setHistoryEndDate] = useState('')
  const [historyBookings, setHistoryBookings] = useState<Booking[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)

  // Report filters
  const [reportStartDate, setReportStartDate] = useState('')
  const [reportEndDate, setReportEndDate] = useState('')
  const [reportMinValue, setReportMinValue] = useState('')
  const [reportMaxValue, setReportMaxValue] = useState('')
  const [reportSearch, setReportSearch] = useState('')
  const [reportSource, setReportSource] = useState<'' | 'MANUAL' | 'PUBLIC' | 'RENTAL'>('')
  const [reportStats, setReportStats] = useState<BookingStats | null>(null)
  const [reportLoading, setReportLoading] = useState(false)

  useEffect(() => {
    if (filterCustomerDebounceRef.current) clearTimeout(filterCustomerDebounceRef.current)
    filterCustomerDebounceRef.current = setTimeout(() => setDebouncedFilterCustomer(filterCustomer), 400)
    return () => { if (filterCustomerDebounceRef.current) clearTimeout(filterCustomerDebounceRef.current) }
  }, [filterCustomer])

  useEffect(() => {
    if (historySearchDebounceRef.current) clearTimeout(historySearchDebounceRef.current)
    historySearchDebounceRef.current = setTimeout(() => setDebouncedHistorySearch(historySearch), 400)
    return () => { if (historySearchDebounceRef.current) clearTimeout(historySearchDebounceRef.current) }
  }, [historySearch])

  // `silent`: atualização em segundo plano, sem spinner por cima da lista.
  const load = useCallback(async (silent?: unknown) => {
    if (silent !== true) setLoading(true)
    try {
      const params: Record<string, string> = { sort }
      if (filterCreatedDate) params.createdDate = filterCreatedDate
      if (filterCourt) params.courtId = filterCourt
      if (filterStatus) params.status = filterStatus
      if (debouncedFilterCustomer) params.customerName = debouncedFilterCustomer
      if (filterSource) params.source = filterSource
      if (filterCoupon === '__any__') params.hasCoupon = 'true'
      else if (filterCoupon === '__none__') params.hasCoupon = 'false'
      else if (filterCoupon) params.couponCode = filterCoupon
      setBookings(await bookingsApi.listBookings(params))
    } catch {
      if (silent !== true) toast.error('Erro ao carregar agendamentos')
    } finally {
      setLoading(false)
    }
  }, [filterCreatedDate, filterCourt, filterStatus, debouncedFilterCustomer, filterSource, filterCoupon, sort])

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true)
    try {
      const params: Record<string, string> = { status: 'COMPLETED' }
      if (debouncedHistorySearch) params.search = debouncedHistorySearch
      if (historyCourt) params.courtId = historyCourt
      if (historyStartDate) params.startDate = historyStartDate
      if (historyEndDate) params.endDate = historyEndDate
      const data = await bookingsApi.listBookings(params)
      // History shows only completed bookings that were paid
      setHistoryBookings(data.filter((b) => b.status === 'COMPLETED'))
    } catch {
      toast.error('Erro ao carregar histórico')
    } finally {
      setHistoryLoading(false)
    }
  }, [debouncedHistorySearch, historyCourt, historyStartDate, historyEndDate])

  const loadReport = useCallback(async () => {
    setReportLoading(true)
    try {
      const params: { startDate?: string; endDate?: string; minValue?: number; maxValue?: number; search?: string; source?: 'MANUAL' | 'PUBLIC' | 'RENTAL' } = {}
      if (reportStartDate) params.startDate = reportStartDate
      if (reportEndDate) params.endDate = reportEndDate
      if (reportMinValue) params.minValue = Number(reportMinValue)
      if (reportMaxValue) params.maxValue = Number(reportMaxValue)
      if (reportSearch) params.search = reportSearch
      if (reportSource) params.source = reportSource
      setReportStats(await bookingsApi.getBookingStats(params))
    } catch {
      toast.error('Erro ao carregar relatório')
    } finally {
      setReportLoading(false)
    }
  }, [reportStartDate, reportEndDate, reportMinValue, reportMaxValue, reportSearch, reportSource])

  useEffect(() => { courtsApi.listCourts().then(setCourts) }, [])
  useEffect(() => { marketingApi.listCoupons().then(setCoupons).catch(() => {}) }, [])
  useEffect(() => { if (viewMode === 'list') load() }, [load, viewMode])
  // Reservas feitas pelo link público ou em outro computador aparecem sozinhas (pausa com formulário aberto).
  useLiveRefresh(() => load(true), { interval: 30_000, enabled: viewMode === 'list' && !formOpen && !detailOpen })
  useEffect(() => { if (viewMode === 'history') loadHistory() }, [viewMode, loadHistory])
  // Só busca automaticamente ao entrar na aba — depois disso, só via botão
  // "Filtrar" (os filtros de valor/busca digitados a cada tecla não devem
  // disparar uma requisição sozinhos).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (viewMode === 'report' && !reportStats) loadReport() }, [viewMode])

  // Fechou um formulário, o detalhe ou uma confirmação: a agenda do dia recarrega.
  const anyDialogOpen = formOpen || detailOpen || adHocOpen || !!transferTarget || !!cancelTarget || !!viewOrderId
  useEffect(() => { if (!anyDialogOpen) setBoardKey((k) => k + 1) }, [anyDialogOpen])

  function openNewBooking(slot?: { courtId: string; date: string; startTimes: string[] }) {
    setPreSelect(slot)
    setFormOpen(true)
  }

  function openDetail(booking: Booking) {
    setSelected(booking)
    setDetailOpen(true)
  }

  // Ações do menu ⋮ — as mesmas regras do detalhe do agendamento.
  const billsByOrder = (b: Booking) => b.status === 'CONFIRMED' && b.source !== 'RENTAL' && !b.payment
  async function openComanda(b: Booking) {
    setMenu(null)
    if (!b.rotating && b.orderId) { setViewOrderId(b.orderId); return }
    setActionBusy(true)
    try {
      const updated = await bookingsApi.openBookingOrder(b.id)
      load(true)
      if (updated.orderId) setViewOrderId(updated.orderId)
      else toast.success(b.rotating ? 'Comandas abertas: a vaga de cada pessoa foi lançada' : 'Comandas abertas para cada pessoa da divisão')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao abrir a comanda')
    } finally {
      setActionBusy(false)
    }
  }
  async function confirmCancel() {
    if (!cancelTarget) return
    setActionBusy(true)
    try {
      await bookingsApi.updateBookingStatus(cancelTarget.id, 'CANCELLED')
      toast.success('Agendamento cancelado')
      setCancelTarget(null)
      load(true)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao cancelar')
    } finally {
      setActionBusy(false)
    }
  }

  const statusOptions = [
    { value: '', label: 'Todos os status' },
    { value: 'CONFIRMED', label: 'Confirmado' },
    { value: 'COMPLETED', label: 'Concluído' },
    { value: 'CANCELLED', label: 'Cancelado' },
    { value: 'NO_SHOW', label: 'Não compareceu' },
  ]

  const columns = [
    {
      key: 'court',
      header: 'Quadra',
      cell: (b: Booking) => <span className="font-medium text-gray-900 dark:text-gray-100">{b.court?.name ?? '—'}</span>,
    },
    {
      key: 'customer',
      header: 'Cliente',
      cell: (b: Booking) => (
        <div>
          <p className="font-medium text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
            {b.customerName}
            {b.source === 'RENTAL' && (
              <span className="shrink-0 text-[10px] font-semibold text-fg bg-gray-100 dark:bg-gray-800 border border-dashed border-gray-400 px-1.5 py-0.5 rounded-full">
                Mensalista
              </span>
            )}
            {b.source === 'PUBLIC' && (
              <span title="Agendado pelo link público" className="inline-flex shrink-0">
                <Globe size={12} className="text-blue-500" />
              </span>
            )}
            {b.premium && (
              <span
                title={b.periodLabel ?? 'Horário mais desejado'}
                className="inline-flex items-center gap-0.5 shrink-0 text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-amber-100 dark:bg-amber-900/30 border border-amber-300 dark:border-amber-700 px-1.5 py-0.5 rounded-full"
              >
                <Flame size={9} /> MAIS DESEJADO
              </span>
            )}
            {b.couponCode && (
              <span
                title={`Cupom ${b.couponCode}${b.discountAmount ? ` — desconto de ${formatCurrency(Number(b.discountAmount))}` : ''}`}
                className="inline-flex items-center gap-0.5 shrink-0 text-[10px] font-bold text-teal-700 dark:text-teal-400 bg-teal-100 dark:bg-teal-900/30 border border-teal-300 dark:border-teal-700 px-1.5 py-0.5 rounded-full"
              >
                <Ticket size={9} /> {b.couponCode}
              </span>
            )}
          </p>
          <p className="text-xs text-fg-muted">{displayPhone(b.customerPhone)}</p>
        </div>
      ),
    },
    {
      key: 'datetime',
      header: 'Data / Hora',
      cell: (b: Booking) => (
        <div>
          <p>{formatDate(b.date)}</p>
          <p className="text-xs text-fg-muted flex items-center gap-1.5">
            {b.startTime} – {b.endTime}
            <RainIndicator forecast={rainForecast} date={b.date} startTime={b.startTime} endTime={b.endTime} size={12} />
          </p>
        </div>
      ),
    },
    {
      key: 'price',
      header: 'Valor',
      cell: (b: Booking) => <span className="font-medium text-gray-900 dark:text-gray-100">{formatCurrency(Number(b.totalPrice))}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (b: Booking) => <Badge label={BOOKING_STATUS_LABELS[b.status]} status={b.status} />,
    },
    {
      key: 'payment',
      header: 'Pgto',
      cell: (b: Booking) => (
        <Badge
          label={b.payment ? (b.payment.status === 'PAID' ? 'Pago' : 'Pendente') : '—'}
          status={b.payment?.status ?? 'gray'}
        />
      ),
    },
  ]

  // Só na Lista: administradores transferem agendamentos confirmados (inclusive
  // ocorrências de mensalista) para outra quadra.
  const LIST_GRID =
    'grid grid-cols-[minmax(150px,1.25fr)_minmax(130px,1fr)_minmax(190px,1.7fr)_minmax(90px,.7fr)_minmax(110px,.9fr)_minmax(80px,.7fr)_48px] gap-x-4 items-center px-4'

  function weekdayShort(date: string) {
    const d = new Date(date.slice(0, 10) + 'T12:00:00')
    return d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')
  }

  function initials(name: string) {
    return (name.trim().slice(0, 2) || '?').toUpperCase()
  }

  const activeFilterChips = [
    filterCourt ? courts.find((c) => c.id === filterCourt)?.name ?? '' : 'Todas as quadras',
    filterStatus ? statusOptions.find((s) => s.value === filterStatus)?.label ?? '' : 'Todos os status',
    'Mais recentes primeiro',
  ].filter(Boolean)


  return (
    <Layout title="Agendamentos" hideTitle>
      <div className="flex flex-col gap-4">
        {/* Cabeçalho (visual Pulso): título + dia à esquerda; navegação do dia e ações à direita */}
        <div className="flex items-end justify-between gap-x-4 gap-y-3 flex-wrap">
          <div className="min-w-0">
            <h1 className="hidden lg:block text-2xl font-semibold tracking-tight text-fg">Agendamentos</h1>
            <p className="text-sm text-fg-muted capitalize">
              {formatDate(viewMode === 'day' ? dayDate : todayDate, "EEEE, d 'de' MMMM")}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {viewMode === 'day' && (
              <>
                <Button variant="ghost" onClick={() => setDayDate((d) => shiftDay(d, -1))}>
                  ‹ {dayDate === todayDate ? 'Ontem' : 'Anterior'}
                </Button>
                <Button variant="secondary" onClick={() => setDayDate(todayDate)}>Hoje</Button>
                <Button variant="ghost" onClick={() => setDayDate((d) => shiftDay(d, 1))}>
                  {dayDate === todayDate ? 'Amanhã' : 'Próximo'} ›
                </Button>
              </>
            )}
            {isAdmin && (
              <Button variant="secondary" onClick={() => setAdHocOpen(true)}>
                <Plus size={16} /> Avulso
              </Button>
            )}
            <Button onClick={() => openNewBooking()}>Novo agendamento</Button>
          </div>
        </div>

        {/* Abas */}
        <div className="max-w-full max-sm:overflow-x-auto max-sm:[scrollbar-width:none] max-sm:[&::-webkit-scrollbar]:hidden">
          <div className="inline-flex gap-0.5 p-1 rounded-full border border-border bg-surface w-max">
            {VIEW_TABS.map(({ mode, label }) => (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                className={`px-3.5 sm:px-4 h-8 text-[13px] font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === mode ? 'bg-surface-hover text-fg font-semibold' : 'text-fg-muted hover:text-fg'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* ── Dia: uma coluna por quadra ── */}
        {viewMode === 'day' && (
          <BookingsDayBoard
            courts={courts.filter((c) => c.active)}
            date={dayDate}
            onBookingClick={openDetail}
            // Abre com quadra, dia e o horário clicado já marcado.
            onFreeSlotClick={(courtId, date, startTime) => openNewBooking({ courtId, date, startTimes: [startTime] })}
            refreshKey={boardKey}
          />
        )}

        {/* List filters card */}
        {viewMode === 'list' && (
          <div className="bg-surface rounded-2xl border border-border p-4 flex flex-col gap-4">
            <div className="flex items-end gap-4 flex-wrap">
              <label className="flex flex-col gap-1 flex-1 basis-64 min-w-0">
                <span className="text-xs font-medium text-fg-muted">Cliente</span>
                <span className="relative block">
                  <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Buscar por nome ou telefone"
                    value={filterCustomer}
                    onChange={(e) => setFilterCustomer(e.target.value)}
                    className="w-full h-10 pl-9 pr-3 text-sm rounded-lg border border-border bg-surface text-fg placeholder:text-fg-muted hover:bg-surface-hover focus:border-orange-500 focus:ring-1 focus:ring-orange-400 outline-none"
                  />
                </span>
              </label>
              <div className="flex flex-col gap-1">
                <span id="lbl-feito-em" className="text-xs font-medium text-fg-muted">Feito em</span>
                <div role="group" aria-labelledby="lbl-feito-em" className="inline-flex h-10 p-[3px] gap-0.5 rounded-lg border border-border bg-surface-hover">
                  {[
                    { label: 'Hoje', value: toInputDate(new Date()) },
                    { label: 'Todos', value: '' },
                  ].map(({ label, value }) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setFilterCreatedDate(value)}
                      className={`px-3.5 text-[13px] rounded-md font-semibold transition-colors ${
                        filterCreatedDate === value
                          ? 'bg-orange-500 text-white'
                          : 'text-fg-muted hover:text-fg'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <DatePicker label="Data do feito em" value={filterCreatedDate} onChange={(e) => setFilterCreatedDate(e.target.value)} className="w-44 h-10" />
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-4">
              <Select
                label="Quadra"
                options={[{ value: '', label: 'Todas' }, ...courts.map((c) => ({ value: c.id, label: c.name }))]}
                value={filterCourt}
                onChange={(e) => setFilterCourt(e.target.value)}
                className="h-10"
              />
              <Select
                label="Status"
                options={statusOptions}
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="h-10"
              />
              <Select
                label="Origem"
                options={[
                  { value: '', label: 'Todas as origens' },
                  { value: 'PUBLIC', label: 'Só online (link público)' },
                  { value: 'MANUAL', label: 'Só manual' },
                  { value: 'RENTAL', label: 'Só mensalistas' },
                ]}
                value={filterSource}
                onChange={(e) => setFilterSource(e.target.value as '' | 'MANUAL' | 'PUBLIC' | 'RENTAL')}
                className="h-10"
              />
              <Select
                label="Cupom"
                options={[
                  { value: '', label: 'Todos' },
                  { value: '__any__', label: 'Com cupom (qualquer)' },
                  { value: '__none__', label: 'Sem cupom' },
                  ...coupons.map((c) => ({ value: c.code, label: c.code })),
                ]}
                value={filterCoupon}
                onChange={(e) => setFilterCoupon(e.target.value)}
                className="h-10"
              />
            </div>
          </div>
        )}

        {/* ── Lista ── */}
        {viewMode === 'list' && (
          <>
            {bookings.length === 0 && !loading ? (
              <EmptyState
                icon={<CalendarDays size={48} />}
                title="Nenhum agendamento encontrado"
                description="Tente alterar os filtros ou crie um novo agendamento"
                action={{ label: 'Novo Agendamento', onClick: () => setFormOpen(true) }}
              />
            ) : (
              <div className="bg-surface rounded-2xl border border-border overflow-hidden">
                {/* Resumo + filtros ativos */}
                {!loading && (
                  <div className="flex items-center justify-between gap-3 flex-wrap p-4">
                    <div className="flex items-center gap-3">
                      <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-primary-soft text-primary-soft-fg">
                        <CalendarDays size={18} />
                      </div>
                      <div>
                        <p className="text-[28px] leading-[30px] font-semibold text-fg">{bookings.length}</p>
                        <p className="text-xs text-fg-muted">
                          agendamento{bookings.length !== 1 ? 's' : ''}
                          {filterCreatedDate
                            ? ` feito${bookings.length !== 1 ? 's' : ''} em ${new Date(filterCreatedDate + 'T12:00:00').toLocaleDateString('pt-BR')}`
                            : ' no total'}
                          {filterSource === 'PUBLIC' ? ' · online' : filterSource === 'MANUAL' ? ' · manual' : filterSource === 'RENTAL' ? ' · mensalistas' : ''}
                          {filterCoupon === '__any__' ? ' · com cupom' : filterCoupon === '__none__' ? ' · sem cupom' : filterCoupon ? ` · cupom ${filterCoupon}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {activeFilterChips.map((chip) => (
                        <span key={chip} className="inline-flex items-center h-6 px-2.5 rounded-full bg-tone-gray-bg text-tone-gray-fg text-xs font-semibold">
                          {chip}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <ScrollX className="border-t border-border">
                  <div role="table" aria-label="Lista de agendamentos" className="min-w-[960px]">
                    <div role="row" className={`${LIST_GRID} h-10 bg-surface-hover border-b border-border text-[11px] font-semibold uppercase tracking-[.06em] text-fg-muted`}>
                      <span role="columnheader">Data e horário</span>
                      <span role="columnheader">Quadra</span>
                      <span role="columnheader">Cliente</span>
                      <span role="columnheader">Valor</span>
                      <span role="columnheader">Status</span>
                      <span role="columnheader">Pgto</span>
                      <span role="columnheader" />
                    </div>
                    {loading ? (
                      <p className="px-4 py-8 text-center text-sm text-fg-muted">Carregando...</p>
                    ) : (
                      bookings.map((b) => (
                        <div
                          key={b.id}
                          role="row"
                          tabIndex={0}
                          onClick={() => openDetail(b)}
                          onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) openDetail(b) }}
                          className={`${LIST_GRID} min-h-[68px] py-2 border-b border-border last:border-b-0 cursor-pointer hover:bg-surface-hover transition-colors focus-visible:outline-2 focus-visible:outline-orange-400 focus-visible:-outline-offset-2`}
                        >
                          <div role="cell">
                            <p className="font-semibold text-fg">{formatDate(b.date)}</p>
                            <p className="text-xs text-fg-muted flex items-center gap-1.5">
                              {weekdayShort(b.date)} · {b.startTime} – {b.endTime}
                              <RainIndicator forecast={rainForecast} date={b.date} startTime={b.startTime} endTime={b.endTime} size={12} />
                            </p>
                          </div>
                          <div role="cell" className="text-fg">{b.court?.name ?? '—'}</div>
                          <div role="cell" className="flex items-center gap-3 min-w-0">
                            <span aria-hidden="true" className="w-9 h-9 shrink-0 rounded-full bg-primary-soft text-primary-soft-fg inline-flex items-center justify-center text-[13px] font-semibold">
                              {initials(b.customerName)}
                            </span>
                            <div className="min-w-0">
                              <p className="font-semibold text-fg flex items-center flex-wrap gap-1.5">
                                {b.customerName}
                                {b.source === 'RENTAL' && (
                                  <span className="shrink-0 inline-flex items-center h-5 px-2 rounded-full bg-primary-soft text-primary-soft-fg text-[11px] font-semibold">
                                    Mensalista
                                  </span>
                                )}
                                {b.source === 'PUBLIC' && (
                                  <span title="Agendado pelo link público" className="shrink-0 inline-flex items-center gap-1 h-5 px-2 rounded-full bg-tone-sky-bg text-tone-sky-fg text-[11px] font-semibold">
                                    <Globe size={12} /> Online
                                  </span>
                                )}
                                {b.premium && (
                                  <span
                                    title={b.periodLabel ?? 'Horário mais desejado'}
                                    className="inline-flex items-center gap-0.5 shrink-0 h-5 px-2 rounded-full bg-tone-amber-bg text-tone-amber-fg text-[11px] font-bold"
                                  >
                                    <Flame size={11} /> MAIS DESEJADO
                                  </span>
                                )}
                                {b.couponCode && (
                                  <span
                                    title={`Cupom ${b.couponCode}${b.discountAmount ? ` — desconto de ${formatCurrency(Number(b.discountAmount))}` : ''}`}
                                    className="inline-flex items-center gap-0.5 shrink-0 h-5 px-2 rounded-full bg-tone-green-bg text-tone-green-fg text-[11px] font-bold"
                                  >
                                    <Ticket size={11} /> {b.couponCode}
                                  </span>
                                )}
                              </p>
                              {b.customerPhone && <p className="text-xs text-fg-muted">{displayPhone(b.customerPhone)}</p>}
                            </div>
                          </div>
                          <div role="cell" className="font-semibold text-fg">{formatCurrency(Number(b.totalPrice))}</div>
                          <div role="cell"><Badge label={BOOKING_STATUS_LABELS[b.status]} status={b.status} /></div>
                          <div role="cell">
                            <Badge
                              label={b.payment ? (b.payment.status === 'PAID' ? 'Pago' : 'Pendente') : b.orderId ? 'Na comanda' : '—'}
                              status={b.payment?.status ?? 'gray'}
                            />
                          </div>
                          <div role="cell">
                            <button
                              type="button"
                              title="Ações"
                              aria-label={`Ações do agendamento de ${b.customerName}`}
                              aria-haspopup="menu"
                              aria-expanded={menu?.booking.id === b.id}
                              onClick={(e) => {
                                e.stopPropagation()
                                const r = e.currentTarget.getBoundingClientRect()
                                setMenu((m) => (m?.booking.id === b.id ? null : { booking: b, top: r.bottom + 4, right: Math.max(8, window.innerWidth - r.right) }))
                              }}
                              className="inline-flex items-center justify-center w-11 h-11 rounded-lg text-fg-muted hover:bg-primary-soft hover:text-primary-soft-fg transition-colors"
                            >
                              <MoreVertical size={18} />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </ScrollX>
              </div>
            )}
          </>
        )}

        {/* ── Calendário ── */}
        {(viewMode === 'week' || viewMode === 'month') && (
          <BookingsCalendar
            key={viewMode}
            initialView={viewMode}
            courts={courts.filter((c) => c.active)}
            onBookingClick={openDetail}
            canTransfer={isAdmin}
            onEmptyDayClick={(date, startTime) => openNewBooking({ courtId: '', date, startTimes: [startTime] })}
          />
        )}

        {/* ── Histórico ── */}
        {viewMode === 'history' && (
          <div className="flex flex-col gap-4">
            <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-4 flex items-end gap-3 flex-wrap">
              <div className="relative flex-1 min-w-48">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Buscar por nome, telefone..."
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none"
                />
              </div>
              <Select
                label="Quadra"
                options={[{ value: '', label: 'Todas' }, ...courts.map((c) => ({ value: c.id, label: c.name }))]}
                value={historyCourt}
                onChange={(e) => setHistoryCourt(e.target.value)}
                className="w-40"
              />
              <DatePicker label="De" value={historyStartDate} onChange={(e) => setHistoryStartDate(e.target.value)} className="w-36" />
              <DatePicker label="Até" value={historyEndDate} onChange={(e) => setHistoryEndDate(e.target.value)} className="w-36" />
            </div>

            {historyLoading ? (
              <div className="flex justify-center py-16"><Spinner size="lg" className="text-orange-500" /></div>
            ) : historyBookings.length === 0 ? (
              <EmptyState
                icon={<History size={48} />}
                title="Nenhum agendamento no histórico"
                description="Tente ajustar os filtros de busca"
              />
            ) : (
              <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden overflow-x-auto">
                <Table
                  columns={[
                    ...columns,
                    {
                      key: 'valor',
                      header: 'Valor',
                      cell: (b: Booking) => <span className="font-medium text-gray-900 dark:text-gray-100">{formatCurrency(Number(b.totalPrice))}</span>,
                    },
                  ].filter((c, i, arr) => arr.findIndex(x => x.key === c.key) === i)}
                  data={historyBookings}
                  keyExtractor={(b) => b.id}
                  onRowClick={openDetail}
                />
              </div>
            )}

            {!historyLoading && historyBookings.length > 0 && (
              <div className="flex items-center justify-between flex-wrap gap-2">
                <p className="text-xs text-gray-400 dark:text-gray-500">
                  {historyBookings.length} agendamento{historyBookings.length !== 1 ? 's' : ''} encontrado{historyBookings.length !== 1 ? 's' : ''}
                </p>
                <Button variant="secondary" onClick={() => exportHistoryCSV(historyBookings)}>
                  <Download size={14} /> Exportar CSV
                </Button>
              </div>
            )}
          </div>
        )}

        {/* ── Relatório ── */}
        {viewMode === 'report' && (
          <div className="flex flex-col gap-6">
            <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-4 flex items-end gap-3 flex-wrap">
              <div className="relative flex-1 min-w-48">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Buscar cliente (nome ou telefone)..."
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadReport()}
                  className="w-full pl-8 pr-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none"
                />
              </div>
              <DatePicker label="De" value={reportStartDate} onChange={(e) => setReportStartDate(e.target.value)} className="w-36" />
              <DatePicker label="Até" value={reportEndDate} onChange={(e) => setReportEndDate(e.target.value)} className="w-36" />
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-fg">Valor mín.</label>
                <MoneyInput
                  bare optional placeholder="R$ 0,00"
                  value={reportMinValue}
                  onValueChange={(v) => setReportMinValue(v === null ? '' : String(v))}
                  className="w-32 px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-fg">Valor máx.</label>
                <MoneyInput
                  bare optional placeholder="R$ 0,00"
                  value={reportMaxValue}
                  onValueChange={(v) => setReportMaxValue(v === null ? '' : String(v))}
                  className="w-32 px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none"
                />
              </div>
              <Select
                label="Origem"
                options={[
                  { value: '', label: 'Todas as origens' },
                  { value: 'MANUAL', label: 'Só manual' },
                  { value: 'PUBLIC', label: 'Só link público' },
                  { value: 'RENTAL', label: 'Só mensalistas' },
                ]}
                value={reportSource}
                onChange={(e) => setReportSource(e.target.value as '' | 'MANUAL' | 'PUBLIC' | 'RENTAL')}
                className="w-40"
              />
              <Button onClick={loadReport} loading={reportLoading}>Filtrar</Button>
            </div>

            {reportLoading || !reportStats ? (
              <div className="flex justify-center py-16"><Spinner size="lg" className="text-orange-500" /></div>
            ) : (
              <>
                <p className="text-xs text-gray-400 dark:text-gray-500 -mt-2">
                  Período considerado: {formatDate(reportStats.period.startDate)} até {formatDate(reportStats.period.endDate)}
                  {!reportStartDate && !reportEndDate && ' (padrão: últimos 30 dias — defina "De"/"Até" para mudar)'}
                </p>

                {reportStats.searchResult && (
                  <Card className="border-orange-200 dark:border-orange-900/40 bg-orange-50/50 dark:bg-orange-900/10">
                    <p className="text-xs text-fg-muted mb-1">Resultado da busca "{reportSearch}" no período</p>
                    <p className="text-xl font-bold text-gray-900 dark:text-gray-100">
                      {reportStats.searchResult.count} agendamento{reportStats.searchResult.count !== 1 ? 's' : ''}
                      <span className="text-orange-600 font-bold ml-2">{formatCurrency(reportStats.searchResult.total)}</span>
                    </p>
                  </Card>
                )}

                {/* Summary cards — período selecionado */}
                <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
                  <Card><p className="text-xs text-fg-muted mb-1">Agendamentos no período</p><p className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100">{reportStats.totalFiltered}</p></Card>
                  <Card><p className="text-xs text-fg-muted mb-1">Valor total</p><p className="text-lg min-[400px]:text-xl sm:text-2xl font-bold text-orange-600 break-words">{formatCurrency(reportStats.totalValue)}</p></Card>
                  <Card><p className="text-xs text-fg-muted mb-1">Média por dia (período)</p><p className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100">{reportStats.avgPerDay.toFixed(1)}</p></Card>
                  <Card><p className="text-xs text-fg-muted mb-1">Média por semana (período)</p><p className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100">{reportStats.avgPerWeek.toFixed(1)}</p></Card>
                </div>

                {/* Janelas fixas — últimos 30 dias / total histórico */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Card>
                    <p className="text-xs text-fg-muted mb-1">Média diária (últimos 30 dias)</p>
                    <p className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100">{reportStats.avgLast30Days.toFixed(1)}</p>
                  </Card>
                  <Card>
                    <p className="text-xs text-fg-muted mb-1">Cliente que mais agendou (últimos 30 dias)</p>
                    {reportStats.topClientLast30Days ? (
                      <p className="text-base font-bold text-gray-900 dark:text-gray-100">
                        {reportStats.topClientLast30Days.name}
                        <span className="text-gray-400 dark:text-gray-500 font-normal text-sm ml-2">
                          {reportStats.topClientLast30Days.count}x · {formatCurrency(reportStats.topClientLast30Days.total)}
                        </span>
                      </p>
                    ) : (
                      <p className="text-sm text-gray-400 dark:text-gray-500">Sem agendamentos nos últimos 30 dias</p>
                    )}
                  </Card>
                </div>

                {/* Ranking geral (histórico completo) */}
                <Card>
                  <div className="flex items-center gap-2 mb-4">
                    <Trophy size={18} className="text-orange-500" />
                    <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">Ranking de clientes (histórico total)</h2>
                  </div>
                  {reportStats.ranking.length === 0 ? (
                    <p className="text-sm text-gray-400 dark:text-gray-500 text-center py-6">Nenhum agendamento encontrado com esses filtros</p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {reportStats.ranking.map((r, i) => (
                        <div key={r.name + i} className="flex items-center gap-3 p-3 rounded-lg bg-gray-50 dark:bg-gray-800">
                          <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                            i === 0 ? 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400' :
                            i === 1 ? 'bg-gray-200 dark:bg-gray-700 text-fg-muted' :
                            i === 2 ? 'bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400' :
                            'bg-gray-100 dark:bg-gray-700 text-fg-muted'
                          }`}>
                            {i < 3 ? <Medal size={13} /> : i + 1}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">{r.name}</p>
                            <p className="text-xs text-fg-muted">{r.count} agendamento{r.count !== 1 ? 's' : ''}</p>
                          </div>
                          <p className="text-sm font-bold text-orange-600 shrink-0">{formatCurrency(r.total)}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </>
            )}
          </div>
        )}
      </div>

      <BookingForm
        open={formOpen}
        onClose={() => { setFormOpen(false); setPreSelect(undefined) }}
        onSuccess={load}
        courts={courts}
        preSelect={preSelect}
      />
      {isAdmin && (
        <AdHocBookingForm open={adHocOpen} onClose={() => setAdHocOpen(false)} onSuccess={load} courts={courts} />
      )}

      {/* Menu ⋮ da linha (posição fixa; clicar fora fecha) */}
      {menu && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} aria-hidden />
          <div
            role="menu"
            style={{ top: menu.top, right: menu.right }}
            className="fixed z-50 w-60 rounded-xl border border-border bg-surface shadow-lg py-1.5 text-sm"
            onKeyDown={(e) => { if (e.key === 'Escape') setMenu(null) }}
          >
            {(() => {
              const b = menu.booking
              const item = 'flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-fg hover:bg-surface-hover disabled:opacity-50'
              return (
                <>
                  <button role="menuitem" className={item} onClick={() => { setMenu(null); openDetail(b) }}>
                    <Eye size={16} className="text-fg-muted" /> Ver detalhes
                  </button>
                  {billsByOrder(b) && (
                    <button role="menuitem" className={item} disabled={actionBusy} onClick={() => openComanda(b)}>
                      <Receipt size={16} className="text-tone-green-fg" />
                      {b.rotating ? 'Abrir comandas dos participantes' : b.orderId ? 'Abrir comanda' : 'Abrir comanda (quadra + bar)'}
                    </button>
                  )}
                  {isAdmin && b.status === 'CONFIRMED' && (
                    <button role="menuitem" className={item} onClick={() => { setMenu(null); setTransferTarget(b) }}>
                      <ArrowRightLeft size={16} className="text-fg-muted" /> Transferir para outra quadra
                    </button>
                  )}
                  {b.status === 'CONFIRMED' && (
                    <button role="menuitem" className={`${item} text-tone-red-fg`} onClick={() => { setMenu(null); setCancelTarget(b) }}>
                      <XCircle size={16} /> Cancelar agendamento
                    </button>
                  )}
                </>
              )
            })()}
          </div>
        </>
      )}

      <ConfirmDialog
        open={!!cancelTarget}
        onClose={() => setCancelTarget(null)}
        onConfirm={confirmCancel}
        title="Cancelar agendamento"
        message={cancelTarget ? `Cancelar o agendamento de ${cancelTarget.customerName} em ${formatDate(cancelTarget.date)}, ${cancelTarget.startTime}? Se a quadra estiver numa comanda, o valor dela sai da comanda.` : ''}
        confirmLabel="Cancelar agendamento"
        loading={actionBusy}
      />

      {viewOrderId && (
        <OrderDetail open onClose={() => { setViewOrderId(null); load(true) }} orderId={viewOrderId} onRefresh={() => load(true)} />
      )}

      {isAdmin && (
        <TransferBookingModal
          open={!!transferTarget}
          onClose={() => setTransferTarget(null)}
          onSuccess={load}
          booking={transferTarget}
          courts={courts}
        />
      )}

      {selected && (
        <BookingDetail
          open={detailOpen}
          onClose={() => setDetailOpen(false)}
          booking={selected}
          onSuccess={() => { load(); loadHistory(); setDetailOpen(false) }}
          onRefresh={() => { load(); loadHistory() }}
          courts={courts}
        />
      )}
    </Layout>
  )
}
import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { Plus, Search, Pencil, Trash2, CalendarRange, Power, PowerOff, MapPin, ChevronRight, Check, MessageCircle } from 'lucide-react'
import { RentalDetailModal } from './RentalDetailModal'
import { formatCurrency, displayPhone } from '../../utils/format'
import toast from 'react-hot-toast'
import { Layout } from '../../components/layout/Layout'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { DatePicker } from '../../components/ui/DatePicker'
import { RentalForm } from './RentalForm'
import type { Rental, RentalPayment } from '../../types/rental'
import type { Court } from '../../types/court'
import type { RentalReport, RentalReportRow } from '../../api/rentals.api'
import * as rentalsApi from '../../api/rentals.api'
import * as courtsApi from '../../api/courts.api'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { WEEKDAY_LABELS } from '../../constants/shared'
import { errMsg } from '../../utils/apiError'
import { formatDate } from '../../utils/date'
import { weeklyRevenue, scheduleGroups } from '../../utils/rentalSchedule'

// Valor mensal: o fixo do plano personalizado; senão aproximado (valor de uma
// semana — cada dia com seus horários — × ~4.33 semanas).
function rentalMonthlyValue(r: Rental): number {
  if (r.monthlyPrice != null && Number(r.monthlyPrice) > 0) return Number(r.monthlyPrice)
  return weeklyRevenue(r.weekdays, r.slots) * 4.33
}

// Days until expiration; null when indefinite
function daysUntilExpiration(r: Rental): number | null {
  if (!r.endDate) return null
  const end = new Date(r.endDate.slice(0, 10) + 'T00:00:00')
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((end.getTime() - today.getTime()) / (24 * 60 * 60 * 1000))
}

function expirationLabel(r: Rental): { text: string; tone: 'gray' | 'green' | 'orange' | 'red' } {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const start = new Date(r.startDate.slice(0, 10) + 'T00:00:00')
  if (start > today) {
    const daysToStart = Math.round((start.getTime() - today.getTime()) / (24 * 60 * 60 * 1000))
    return { text: `Inicia em ${daysToStart} dia${daysToStart !== 1 ? 's' : ''}`, tone: 'gray' }
  }
  const days = daysUntilExpiration(r)
  if (days === null) return { text: 'Sem prazo definido', tone: 'gray' }
  if (days < 0) return { text: 'Expirada', tone: 'red' }
  if (days === 0) return { text: 'Expira hoje', tone: 'red' }
  if (days <= 7) return { text: `Expira em ${days} dia${days !== 1 ? 's' : ''}`, tone: 'orange' }
  return { text: `Expira em ${days} dias`, tone: 'green' }
}

type PayFilter = 'all' | 'overdue' | 'week' | 'ok'
type DotState = 'paid' | 'overdue' | 'pending' | 'none'

const PAY_FILTERS: { value: PayFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'overdue', label: 'Em atraso' },
  { value: 'week', label: 'Vence esta semana' },
  { value: 'ok', label: 'Em dia' },
]

const DOT_CLASS: Record<DotState, string> = {
  paid: 'bg-tone-green-solid',
  overdue: 'bg-tone-red-solid',
  pending: 'bg-tone-amber-solid',
  none: 'bg-surface-hover border border-border',
}

const MONTH_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

function todayIso(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function lastSixMonths(): { key: string; label: string }[] {
  const now = new Date()
  const out: { key: string; label: string }[] = []
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    out.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: MONTH_SHORT[d.getMonth()] })
  }
  return out
}

interface PaymentInfo {
  status: Exclude<PayFilter, 'all'>
  target: RentalPayment | null
  dots: DotState[]
}

function analyzePayments(payments: RentalPayment[], months: { key: string }[]): PaymentInfo {
  const today = todayIso()
  const pending = payments.filter((p) => p.status !== 'PAID').sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const overdue = pending.filter((p) => p.dueDate.slice(0, 10) < today)
  const target = overdue[0] ?? pending[0] ?? null

  let status: PaymentInfo['status'] = 'ok'
  if (overdue.length > 0) status = 'overdue'
  else if (target) {
    const diff = Math.round((new Date(target.dueDate.slice(0, 10) + 'T00:00:00').getTime() - new Date(today + 'T00:00:00').getTime()) / 86400000)
    if (diff <= 7) status = 'week'
  }

  const dots = months.map(({ key }): DotState => {
    const inMonth = payments.filter((p) => p.dueDate.slice(0, 7) === key)
    if (inMonth.length === 0) return 'none'
    if (inMonth.some((p) => p.status !== 'PAID' && p.dueDate.slice(0, 10) < today)) return 'overdue'
    if (inMonth.some((p) => p.status !== 'PAID')) return 'pending'
    return 'paid'
  })
  return { status, target, dots }
}

function whatsappLink(phone: string | null | undefined, text: string): string | null {
  const digits = (phone ?? '').replace(/\D/g, '')
  if (digits.length < 10) return null
  const full = digits.startsWith('55') && digits.length >= 12 ? digits : `55${digits}`
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`
}

export default function RentalsPage() {
  const [tab, setTab] = useState<'list' | 'report'>('list')
  const [rentals, setRentals] = useState<Rental[]>([])
  const [payments, setPayments] = useState<Record<string, RentalPayment[]>>({})
  const [courts, setCourts] = useState<Court[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [selected, setSelected] = useState<Rental | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [filterActive, setFilterActive] = useState<'all' | 'active' | 'inactive'>('active')
  const [payFilter, setPayFilter] = useState<PayFilter>('all')
  const [detailRental, setDetailRental] = useState<Rental | null>(null)
  const [payTarget, setPayTarget] = useState<{ rental: Rental; payment: RentalPayment } | null>(null)
  const [paying, setPaying] = useState(false)

  const months = useMemo(lastSixMonths, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params = filterActive === 'all' ? {} : { active: filterActive === 'active' }
      const list = await rentalsApi.listRentals(params)
      setRentals(list)
      const results = await Promise.allSettled(list.map((r) => rentalsApi.listRentalPayments(r.id)))
      const map: Record<string, RentalPayment[]> = {}
      list.forEach((r, i) => {
        const res = results[i]
        map[r.id] = res.status === 'fulfilled' ? res.value : []
      })
      setPayments(map)
    } finally { setLoading(false) }
  }, [filterActive])

  useEffect(() => { load() }, [load])
  useEffect(() => { courtsApi.listCourts().then(setCourts) }, [])

  const infoById = useMemo(() => {
    const m: Record<string, PaymentInfo> = {}
    for (const r of rentals) m[r.id] = analyzePayments(payments[r.id] ?? [], months)
    return m
  }, [rentals, payments, months])

  const searched = search.trim()
    ? rentals.filter(r =>
        r.clientName.toLowerCase().includes(search.toLowerCase()) ||
        (r.court?.name ?? '').toLowerCase().includes(search.toLowerCase())
      )
    : rentals
  const filtered = payFilter === 'all' ? searched : searched.filter((r) => infoById[r.id]?.status === payFilter)

  const activeRentals = rentals.filter((r) => r.active)
  const forecast = activeRentals.reduce((s, r) => s + rentalMonthlyValue(r), 0)
  const overdueRentals = activeRentals.filter((r) => infoById[r.id]?.status === 'overdue')
  const overdueTotal = overdueRentals.reduce((s, r) => {
    const today = todayIso()
    return s + (payments[r.id] ?? []).filter((p) => p.status !== 'PAID' && p.dueDate.slice(0, 10) < today).reduce((a, p) => a + Number(p.amount), 0)
  }, 0)

  async function handleToggleActive(rental: Rental) {
    try {
      await rentalsApi.updateRental(rental.id, { active: !rental.active })
      toast.success(rental.active ? 'Mensalista desativado' : 'Mensalista ativado')
      load()
    } catch (err) { toast.error(errMsg(err) ?? 'Erro ao atualizar') }
  }

  async function handleDelete() {
    if (!selected) return
    setDeleting(true)
    try {
      await rentalsApi.deleteRental(selected.id)
      toast.success('Mensalista removido')
      setDeleteOpen(false)
      load()
    } catch (err) { toast.error(errMsg(err) ?? 'Erro ao remover') }
    finally { setDeleting(false) }
  }

  async function handleRegisterPayment() {
    if (!payTarget) return
    setPaying(true)
    try {
      await rentalsApi.toggleRentalPayment(payTarget.rental.id, payTarget.payment.id, true)
      toast.success('Pagamento registrado')
      setPayTarget(null)
      load()
    } catch (err) { toast.error(errMsg(err) ?? 'Erro ao registrar pagamento') }
    finally { setPaying(false) }
  }

  function openNew() { setSelected(null); setFormOpen(true) }

  return (
    <Layout title="Mensalistas">
      <div className="flex flex-col gap-5">
        {/* Tabs */}
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="inline-flex gap-0.5 p-1 rounded-full border border-border bg-surface">
            {(['list', 'report'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-4 h-8 text-[13px] font-medium rounded-full transition-colors ${
                  tab === t ? 'bg-surface-hover text-fg font-semibold' : 'text-fg-muted hover:text-fg'
                }`}
              >
                {t === 'list' ? 'Mensalistas' : 'Relatório'}
              </button>
            ))}
          </div>
          {tab === 'list' && (
            <Button onClick={openNew}>
              <Plus size={16} /> Novo mensalista
            </Button>
          )}
        </div>

        {tab === 'list' && (
          <>
            {/* Resumo */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Card className="!p-4">
                <p className="text-xs text-fg-muted mb-1">Mensalistas ativos</p>
                <p className="text-[26px] leading-tight font-extrabold italic tracking-[-.02em] text-fg">{activeRentals.length}</p>
              </Card>
              <Card className="!p-4">
                <p className="text-xs text-fg-muted mb-1">Receita prevista / mês</p>
                <p className="text-[26px] leading-tight font-extrabold italic tracking-[-.02em] text-fg">{formatCurrency(forecast)}</p>
              </Card>
              <Card className="!p-4">
                <p className="text-xs text-fg-muted mb-1">Em atraso</p>
                <p className="text-[26px] leading-tight font-extrabold italic tracking-[-.02em] text-tone-red-fg">
                  {overdueRentals.length}
                  {overdueTotal > 0 && <span className="text-sm font-semibold text-fg-muted ml-2">{formatCurrency(overdueTotal)}</span>}
                </p>
              </Card>
            </div>

            {/* Filtros */}
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex gap-1.5 flex-wrap">
                {PAY_FILTERS.map((f) => (
                  <button
                    key={f.value}
                    onClick={() => setPayFilter(f.value)}
                    className={`px-3.5 h-8 rounded-full text-xs font-semibold italic transition-colors ${
                      payFilter === f.value ? 'bg-fg text-background' : 'bg-surface border border-border text-fg-muted hover:bg-surface-hover'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <div className="flex rounded-lg border border-border overflow-hidden shrink-0 ml-auto">
                {(['all', 'active', 'inactive'] as const).map((f) => (
                  <button key={f} onClick={() => setFilterActive(f)}
                    className={`px-3 h-8 text-xs font-semibold italic transition-colors ${filterActive === f ? 'bg-fg text-background' : 'bg-surface text-fg-muted hover:bg-surface-hover'} ${f !== 'all' ? 'border-l border-border' : ''}`}
                  >
                    {f === 'all' ? 'Todos' : f === 'active' ? 'Ativos' : 'Inativos'}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-64">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted pointer-events-none" />
                <input type="text" placeholder="Buscar cliente ou quadra..." value={search} onChange={e => setSearch(e.target.value)}
                  className="w-full pl-8 pr-3 h-[38px] text-sm not-italic rounded-lg border border-border focus:border-orange-500 focus:ring-1 focus:ring-orange-400 outline-none bg-surface text-fg placeholder:text-fg-muted" />
              </div>
            </div>

            {loading ? (
              <div className="flex justify-center py-16"><Spinner size="lg" className="text-orange-500" /></div>
            ) : filtered.length === 0 ? (
              <EmptyState icon={<CalendarRange size={48} />} title="Nenhum mensalista encontrado" description="Cadastre mensalistas recorrentes de quadras" action={{ label: 'Novo mensalista', onClick: openNew }} />
            ) : (
              <div className="flex flex-col gap-3">
                {/* legenda dos meses */}
                <div className="hidden md:flex justify-end items-center gap-4 text-[11px] text-fg-muted px-5">
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-tone-green-solid" /> Pago</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-tone-amber-solid" /> A vencer</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-tone-red-solid" /> Atrasado</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-surface-hover border border-border" /> Sem cobrança</span>
                </div>
                {filtered.map((r) => {
                  const info = infoById[r.id]
                  const exp = expirationLabel(r)
                  const toneClass =
                    exp.tone === 'red' ? 'bg-tone-red-bg text-tone-red-fg'
                    : exp.tone === 'orange' ? 'bg-primary-soft text-primary-soft-fg'
                    : exp.tone === 'green' ? 'bg-tone-green-bg text-tone-green-fg'
                    : 'bg-tone-gray-bg text-tone-gray-fg'
                  const target = info?.target ?? null
                  const amount = target ? Number(target.amount) : rentalMonthlyValue(r)
                  const wa = r.active && info?.status === 'overdue' && target
                    ? whatsappLink(
                        r.clientPhone ?? null,
                        `Olá ${r.clientName.split(' ')[0]}, tudo bem? Identificamos a mensalidade de ${formatCurrency(amount)} com vencimento em ${formatDate(target.dueDate.slice(0, 10))} em aberto. Pode nos confirmar o pagamento? Obrigado!`,
                      )
                    : null
                  const statusBadge = !r.active
                    ? <Badge label="Inativo" variant="gray" />
                    : info?.status === 'overdue' ? <Badge label="Em atraso" variant="red" />
                    : info?.status === 'week' ? <Badge label="Vence esta semana" variant="yellow" />
                    : <Badge label="Em dia" variant="green" />
                  return (
                    <div
                      key={r.id}
                      onClick={() => setDetailRental(r)}
                      className={`bg-surface rounded-xl border border-border shadow-card px-4 sm:px-5 py-3.5 cursor-pointer hover:bg-surface-hover transition-colors ${r.active ? '' : 'opacity-60'}`}
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center gap-3 lg:gap-6">
                        {/* Cliente + quadra */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-semibold text-fg truncate">{r.clientName}</p>
                            {statusBadge}
                          </div>
                          <div className="flex items-center gap-1 text-xs text-fg-muted mt-0.5">
                            <MapPin size={11} className="shrink-0" />
                            <span className="truncate">{r.court?.name ?? 'Sem quadra definida'}</span>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap mt-1">
                            {scheduleGroups(r.weekdays, r.slots).map((g, i) => (
                              <span key={i} className="text-xs text-fg-muted">
                                <span className="font-semibold">{g.days}:</span> {g.slots.map((s) => `${s.startTime}–${s.endTime}`).join(', ')}
                              </span>
                            ))}
                            <span className={`px-2 py-0.5 text-[11px] font-semibold italic rounded-full ${toneClass}`}>{exp.text}</span>
                          </div>
                        </div>

                        {/* Valor + vencimento */}
                        <div className="shrink-0 lg:w-36">
                          <p className="text-base font-extrabold italic tracking-[-.02em] text-fg">
                            {formatCurrency(amount)}
                            {!target && <span className="text-xs font-normal not-italic text-fg-muted">/mês</span>}
                          </p>
                          <p className="text-xs text-fg-muted">
                            {target ? `Vence ${formatDate(target.dueDate.slice(0, 10), 'dd/MM')}` : r.paymentDay ? `Dia ${r.paymentDay}` : 'Sem vencimento'}
                          </p>
                        </div>

                        {/* Bolinhas 6 meses */}
                        <div className="flex items-start gap-2 shrink-0">
                          {months.map((m, i) => (
                            <div key={m.key} className="flex flex-col items-center gap-1" title={`${m.label}: ${info?.dots[i] ?? 'none'}`}>
                              <span className={`w-3.5 h-3.5 rounded-full ${DOT_CLASS[info?.dots[i] ?? 'none']}`} />
                              <span className="text-[10px] text-fg-muted">{m.label}</span>
                            </div>
                          ))}
                        </div>

                        {/* Ações */}
                        <div className="flex items-center gap-1.5 shrink-0 flex-wrap" onClick={e => e.stopPropagation()}>
                          {wa && (
                            <a href={wa} target="_blank" rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold italic bg-surface border border-border text-fg hover:bg-surface-hover transition-colors">
                              <MessageCircle size={14} /> Cobrar no WhatsApp
                            </a>
                          )}
                          {r.active && target && (
                            <Button size="sm" onClick={() => setPayTarget({ rental: r, payment: target })}>
                              <Check size={14} /> Registrar pagamento
                            </Button>
                          )}
                          <button onClick={() => handleToggleActive(r)} className="p-1.5 rounded-lg text-fg-muted hover:text-fg hover:bg-surface-hover transition-colors" title={r.active ? 'Desativar' : 'Ativar'}>
                            {r.active ? <PowerOff size={15} /> : <Power size={15} />}
                          </button>
                          <button onClick={() => { setSelected(r); setFormOpen(true) }} className="p-1.5 rounded-lg text-fg-muted hover:text-fg hover:bg-surface-hover transition-colors" title="Editar">
                            <Pencil size={15} />
                          </button>
                          <button onClick={() => { setSelected(r); setDeleteOpen(true) }} className="p-1.5 rounded-lg text-fg-muted hover:text-tone-red-fg hover:bg-tone-red-bg transition-colors" title="Remover">
                            <Trash2 size={15} />
                          </button>
                          <ChevronRight size={15} className="text-fg-muted ml-1 hidden lg:block" />
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}

        {tab === 'report' && <RentalReportTab />}
      </div>

      <RentalDetailModal open={!!detailRental} onClose={() => { setDetailRental(null); load() }} rental={detailRental} />

      <RentalForm open={formOpen} onClose={() => setFormOpen(false)} onSuccess={load} courts={courts} rental={selected ?? undefined} />

      <ConfirmDialog open={deleteOpen} onClose={() => setDeleteOpen(false)} onConfirm={handleDelete}
        title="Remover mensalista" message={`Remover o mensalista "${selected?.clientName}"${selected?.court ? ` em ${selected.court.name}` : ''}?`}
        confirmLabel="Remover" loading={deleting} />

      <ConfirmDialog open={!!payTarget} onClose={() => setPayTarget(null)} onConfirm={handleRegisterPayment}
        title="Registrar pagamento"
        message={payTarget ? `Confirmar o pagamento de ${formatCurrency(Number(payTarget.payment.amount))} (vencimento ${formatDate(payTarget.payment.dueDate.slice(0, 10))}) de ${payTarget.rental.clientName}?` : ''}
        confirmLabel="Registrar" loading={paying} />
    </Layout>
  )
}

function RentalReportTab() {
  const today = new Date().toISOString().slice(0, 10)
  const monthStart = `${today.slice(0, 7)}-01`

  const [startDate, setStartDate] = useState(monthStart)
  const [endDate, setEndDate] = useState(today)
  const [report, setReport] = useState<RentalReport | null>(null)
  const [loading, setLoading] = useState(true)

  const requestIdRef = useRef(0)
  const load = useCallback(async () => {
    const requestId = ++requestIdRef.current
    setLoading(true)
    try {
      const data = await rentalsApi.getRentalReport({ startDate, endDate })
      if (requestId !== requestIdRef.current) return
      setReport(data)
    } catch (err) {
      if (requestId !== requestIdRef.current) return
      toast.error(errMsg(err) ?? 'Erro ao carregar relatório')
    } finally {
      if (requestId === requestIdRef.current) setLoading(false)
    }
  }, [startDate, endDate])

  useEffect(() => { load() }, [load])

  const weekdayData = report?.weekdayActivity.map(w => ({
    name: WEEKDAY_LABELS[w.weekday],
    mensalistas: w.rentalCount,
  })) ?? []

  return (
    <div className="flex flex-col gap-6">
      {/* Filters */}
      <div className="flex items-end gap-3 flex-wrap">
        <DatePicker label="De" value={startDate} onChange={(e) => setStartDate(e.target.value)} disabled={loading} className="w-36" />
        <DatePicker label="Até" value={endDate} onChange={(e) => setEndDate(e.target.value)} disabled={loading} className="w-36" />
        <Button variant="secondary" onClick={load} disabled={loading}>Filtrar</Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" className="text-orange-500" /></div>
      ) : !report ? null : (
        <>
          {/* Summary cards */}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
            <Card>
              <p className="text-xs text-fg-muted mb-1">Mensalistas Ativos</p>
              <p className="text-2xl font-extrabold italic tracking-[-.02em] text-tone-green-fg">{report.activeCount}</p>
            </Card>
            <Card>
              <p className="text-xs text-fg-muted mb-1">Mensalistas Inativos</p>
              <p className="text-2xl font-extrabold italic tracking-[-.02em] text-fg-muted">{report.inactiveCount}</p>
            </Card>
            <Card>
              <p className="text-xs text-fg-muted mb-1">Total de Mensalistas</p>
              <p className="text-2xl font-extrabold italic tracking-[-.02em] text-fg">{report.totalCount}</p>
            </Card>
            <Card>
              <p className="text-xs text-fg-muted mb-1">Receita prevista</p>
              <p className="text-lg min-[400px]:text-xl sm:text-2xl font-extrabold italic tracking-[-.02em] break-words text-primary-soft-fg">{formatCurrency(report.estimatedRevenue)}</p>
              <p className="text-xs text-fg-muted mt-1">No período selecionado</p>
            </Card>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Top courts */}
            <Card>
              <h2 className="text-base font-semibold text-fg mb-4">Quadras com mais mensalistas</h2>
              {report.topCourts.length === 0 ? (
                <p className="text-sm text-fg-muted text-center py-8">Sem dados</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {report.topCourts.map((court, i) => (
                    <div key={i} className="flex items-center justify-between gap-3 py-2 border-b border-border last:border-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-6 h-6 rounded-full bg-primary-soft flex items-center justify-center text-xs font-bold text-primary-soft-fg shrink-0">
                          {i + 1}
                        </div>
                        <p className="text-sm font-medium text-fg truncate">{court.courtName}</p>
                      </div>
                      <div className="flex flex-col items-end sm:flex-row sm:items-center gap-0.5 sm:gap-4 shrink-0 text-sm">
                        <span className="text-fg-muted">{court.rentalCount} mensalista{court.rentalCount !== 1 ? 's' : ''}</span>
                        <span className="font-semibold text-primary-soft-fg">{formatCurrency(court.estimatedRevenue)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Weekday activity chart */}
            <Card>
              <h2 className="text-base font-semibold text-fg mb-4">Atividade por Dia da Semana</h2>
              {weekdayData.length === 0 ? (
                <p className="text-sm text-fg-muted text-center py-8">Sem dados</p>
              ) : (
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={weekdayData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgb(var(--border))" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="mensalistas" fill="rgb(var(--primary))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Card>
          </div>

          {/* Recebimentos no período */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <Card>
              <p className="text-xs text-fg-muted mb-1">Recebido</p>
              <p className="text-xl sm:text-2xl font-extrabold italic tracking-[-.02em] text-tone-green-fg">{formatCurrency(report.paidInPeriod ?? 0)}</p>
              <p className="text-xs text-fg-muted mt-1">Mensalidades com vencimento no período</p>
            </Card>
            <Card>
              <p className="text-xs text-fg-muted mb-1">A receber</p>
              <p className="text-xl sm:text-2xl font-extrabold italic tracking-[-.02em] text-fg">{formatCurrency(report.pendingInPeriod ?? 0)}</p>
              <p className="text-xs text-fg-muted mt-1">Em aberto no período</p>
            </Card>
            <Card>
              <p className="text-xs text-fg-muted mb-1">Em atraso (total)</p>
              <p className="text-xl sm:text-2xl font-extrabold italic tracking-[-.02em] text-tone-red-fg">{formatCurrency(report.overdueTotal ?? 0)}</p>
              <p className="text-xs text-fg-muted mt-1">Vencidas e não pagas, até hoje</p>
            </Card>
          </div>

          <RentalReportTable rows={report.rentals ?? []} />
        </>
      )}
    </div>
  )
}

type RowFilter = 'all' | 'active' | 'overdue' | 'inactive'

function RentalReportTable({ rows }: { rows: RentalReportRow[] }) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<RowFilter>('active')

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows
      .filter((r) => filter === 'all' || (filter === 'active' && r.active) || (filter === 'inactive' && !r.active) || (filter === 'overdue' && r.overdue > 0))
      .filter((r) => !q || r.clientName.toLowerCase().includes(q) || (r.court ?? '').toLowerCase().includes(q))
      .sort((a, b) => b.overdue - a.overdue || a.clientName.localeCompare(b.clientName))
  }, [rows, search, filter])

  const FILTERS: { value: RowFilter; label: string }[] = [
    { value: 'active', label: 'Ativos' },
    { value: 'overdue', label: 'Em atraso' },
    { value: 'inactive', label: 'Inativos' },
    { value: 'all', label: 'Todos' },
  ]

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="text-base font-semibold text-fg">Por mensalista</h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-fg-muted" />
            <input
              value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cliente ou quadra"
              className="h-9 w-48 pl-8 pr-3 text-sm rounded-lg border border-border bg-surface text-fg outline-none focus:border-orange-500"
            />
          </div>
          <div className="inline-flex rounded-lg bg-surface-hover p-0.5 gap-0.5">
            {FILTERS.map((f) => (
              <button
                key={f.value} onClick={() => setFilter(f.value)}
                className={`px-2.5 h-8 rounded-md text-xs font-semibold transition-colors ${filter === f.value ? 'bg-surface text-fg shadow-sm' : 'text-fg-muted hover:text-fg'}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="text-sm text-fg-muted text-center py-8">Nenhum mensalista neste filtro</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] italic uppercase tracking-[.05em] text-fg-muted border-b border-border">
                <th className="py-2 pr-4 font-semibold">Mensalista</th>
                <th className="py-2 pr-4 font-semibold">Horários</th>
                <th className="py-2 pr-4 font-semibold">Plano</th>
                <th className="py-2 pr-4 font-semibold text-right">Recebido</th>
                <th className="py-2 pr-4 font-semibold text-right">A receber</th>
                <th className="py-2 pr-4 font-semibold text-right">Em atraso</th>
                <th className="py-2 font-semibold">Próximo vencimento</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id} className={`border-b border-divider last:border-0 align-top ${r.active ? '' : 'opacity-60'}`}>
                  <td className="py-3 pr-4">
                    <p className="font-medium text-fg">{r.clientName}</p>
                    <p className="text-xs text-fg-muted">{[r.court, displayPhone(r.clientPhone)].filter(Boolean).join(' · ') || '—'}</p>
                  </td>
                  <td className="py-3 pr-4 text-xs text-fg-muted">
                    {scheduleGroups(r.weekdays, r.slots).map((g, i) => (
                      <p key={i}><span className="font-semibold text-fg">{g.days}:</span> {g.slots.map((sl) => `${sl.startTime}–${sl.endTime}`).join(', ')}</p>
                    ))}
                  </td>
                  <td className="py-3 pr-4 text-xs text-fg-muted whitespace-nowrap">
                    {r.paymentFrequency === 'DAILY' ? 'Diária' : r.monthlyPrice ? `Fixo ${formatCurrency(r.monthlyPrice)}/mês` : 'Por jogo'}
                    {r.endDate ? <p>até {formatDate(r.endDate)}</p> : <p>sem término</p>}
                  </td>
                  <td className="py-3 pr-4 text-right font-semibold text-tone-green-fg whitespace-nowrap">{formatCurrency(r.paidInPeriod)}</td>
                  <td className="py-3 pr-4 text-right text-fg whitespace-nowrap">{formatCurrency(r.pendingInPeriod)}</td>
                  <td className={`py-3 pr-4 text-right whitespace-nowrap ${r.overdue > 0 ? 'font-semibold text-tone-red-fg' : 'text-fg-muted'}`}>
                    {r.overdue > 0 ? `${formatCurrency(r.overdue)} (${r.overdueCount})` : '—'}
                  </td>
                  <td className="py-3 text-xs text-fg-muted whitespace-nowrap">
                    {r.nextDue ? `${formatDate(r.nextDue.date)} · ${formatCurrency(r.nextDue.amount)}` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

import { useState, useEffect, useCallback, useRef } from 'react'
import toast from 'react-hot-toast'
import { useSearchParams } from 'react-router-dom'
import { Download, AlertTriangle } from 'lucide-react'
import { Layout } from '../../components/layout/Layout'
import { Card } from '../../components/ui/Card'
import { DatePicker } from '../../components/ui/DatePicker'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import {
  BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'
import * as financialApi from '../../api/financial.api'
import * as barApi from '../../api/bar.api'
import type { BarStats } from '../../api/bar.api'
import type { FinancialSummary, DailyRevenue, RevenueItem } from '../../types/financial'
import { formatCurrency, formatCurrencyAxis } from '../../utils/format'
import { formatDate } from '../../utils/date'
import { METHOD_LABELS } from '../../constants/shared'
import { errMsg } from '../../utils/apiError'
import { downloadCsv } from '../../utils/csv'
import FixedExpensesTab from './FixedExpensesTab'
import ManualEntriesTab from './ManualEntriesTab'

type Source = 'courts' | 'bar' | 'rentals' | 'all'
type QuickPeriod = 'today' | 'week' | 'month' | 'quarter' | 'custom'

const SOURCE_LABELS: Record<Source, string> = {
  courts: 'Quadras', bar: 'Bar', rentals: 'Mensalistas', all: 'Tudo',
}

const TYPE_LABELS: Record<string, string> = {
  court: 'Quadra', bar: 'Bar', rental: 'Mensalista', other: 'Avulsa',
}

function getPeriodDates(period: QuickPeriod): { start: string; end: string } {
  const today = new Date().toISOString().slice(0, 10)
  if (period === 'today') return { start: today, end: today }
  if (period === 'week') {
    const d = new Date()
    d.setDate(d.getDate() - 6)
    return { start: d.toISOString().slice(0, 10), end: today }
  }
  if (period === 'quarter') {
    const d = new Date()
    d.setDate(d.getDate() - 89)
    return { start: d.toISOString().slice(0, 10), end: today }
  }
  if (period === 'month') return { start: `${today.slice(0, 7)}-01`, end: today }
  return { start: `${today.slice(0, 7)}-01`, end: today }
}

function RevenueView() {
  const today = new Date().toISOString().slice(0, 10)
  const monthStart = `${today.slice(0, 7)}-01`

  const [quickPeriod, setQuickPeriod] = useState<QuickPeriod>('month')
  const [startDate, setStartDate] = useState(monthStart)
  const [endDate, setEndDate] = useState(today)
  const [source, setSource] = useState<Source>('courts')

  const [summary, setSummary] = useState<FinancialSummary | null>(null)
  const [prevSummary, setPrevSummary] = useState<FinancialSummary | null>(null)
  const [daily, setDaily] = useState<DailyRevenue[]>([])
  const [stacked, setStacked] = useState<{ date: string; courts: number; rentals: number; bar: number }[]>([])
  const [byCourt, setByCourt] = useState<RevenueItem[]>([])
  const [byMethod, setByMethod] = useState<RevenueItem[]>([])
  const [barStats, setBarStats] = useState<BarStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)

  function getPrevPeriod(start: string, end: string): { prevStart: string; prevEnd: string } {
    const s = new Date(start + 'T00:00:00')
    const e = new Date(end + 'T00:00:00')
    const days = Math.round((e.getTime() - s.getTime()) / 86400000) + 1
    const prevEnd = new Date(s.getTime() - 86400000)
    const prevStart = new Date(prevEnd.getTime() - (days - 1) * 86400000)
    return {
      prevStart: prevStart.toISOString().slice(0, 10),
      prevEnd: prevEnd.toISOString().slice(0, 10),
    }
  }

  const requestIdRef = useRef(0)

  const load = useCallback(async () => {
    const requestId = ++requestIdRef.current
    setLoading(true)
    try {
      const params = { startDate, endDate, source }
      const showCourts = source === 'courts' || source === 'all'
      const { prevStart, prevEnd } = getPrevPeriod(startDate, endDate)
      const [s, d, c, m, bs, prev, dc, dr, db] = await Promise.all([
        financialApi.getSummary(params),
        financialApi.getDailyRevenue(params),
        showCourts ? financialApi.getRevenueByCourt({ startDate, endDate }) : Promise.resolve([]),
        financialApi.getRevenueByMethod({ startDate, endDate, source }),
        source === 'bar' ? barApi.getBarStats(startDate, endDate) : Promise.resolve(null),
        financialApi.getSummary({ startDate: prevStart, endDate: prevEnd, source }),
        source === 'all' ? financialApi.getDailyRevenue({ startDate, endDate, source: 'courts' }) : Promise.resolve([] as DailyRevenue[]),
        source === 'all' ? financialApi.getDailyRevenue({ startDate, endDate, source: 'rentals' }) : Promise.resolve([] as DailyRevenue[]),
        source === 'all' ? financialApi.getDailyRevenue({ startDate, endDate, source: 'bar' }) : Promise.resolve([] as DailyRevenue[]),
      ])
      if (requestId !== requestIdRef.current) return
      setSummary(s)
      setPrevSummary(prev)
      setDaily(d)
      const byDate = new Map<string, { date: string; courts: number; rentals: number; bar: number }>()
      const add = (list: DailyRevenue[], key: 'courts' | 'rentals' | 'bar') => {
        for (const r of list) {
          const row = byDate.get(r.date) ?? { date: r.date, courts: 0, rentals: 0, bar: 0 }
          row[key] += r.revenue
          byDate.set(r.date, row)
        }
      }
      add(dc, 'courts'); add(dr, 'rentals'); add(db, 'bar')
      setStacked([...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)))
      setByCourt(c)
      setByMethod(m)
      setBarStats(bs)
    } catch (err) {
      if (requestId !== requestIdRef.current) return
      toast.error(errMsg(err) ?? 'Erro ao carregar dados financeiros')
    } finally {
      if (requestId === requestIdRef.current) setLoading(false)
    }
  }, [startDate, endDate, source])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    function onFocus() { load() }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [load])

  async function handleExport() {
    setExporting(true)
    try {
      const transactions = await financialApi.getTransactions({ startDate, endDate, source })

      const rows: (string | number)[][] = [
        ['Relatório Financeiro'],
        ['Período', `${startDate} a ${endDate}`],
        ['Origem', SOURCE_LABELS[source]],
        [],
        ['Resumo'],
        ['Total', formatCurrency(summary?.total ?? 0)],
        ['Recebido', formatCurrency(summary?.received ?? 0)],
        ['Pendente', formatCurrency(summary?.pending ?? 0)],
        ['Transações', summary?.paymentCount ?? 0],
        [],
      ]

      if (byCourt.length > 0) {
        rows.push(
          ['Receita por Quadra'],
          ['Quadra', 'Receita', 'Transações'],
          ...byCourt.map((c) => [c.name ?? '—', formatCurrency(c.revenue), c.count]),
          [],
        )
      }

      if (byMethod.length > 0) {
        rows.push(
          ['Formas de Pagamento'],
          ['Forma', 'Receita', 'Transações'],
          ...byMethod.map((m) => [METHOD_LABELS[m.method ?? ''] ?? (m.method || 'Outro'), formatCurrency(m.revenue), m.count]),
          [],
        )
      }

      if (barStats && barStats.byMargin.length > 0) {
        rows.push(
          ['Maior Margem de Lucro (bar)'],
          ['Produto', 'Custo', 'Venda', 'Qtd', 'Margem'],
          ...barStats.byMargin.map((p) => [p.name, formatCurrency(p.costPrice), formatCurrency(p.salePrice), p.quantity, `${p.margin.toFixed(1)}%`]),
          [],
        )
      }

      rows.push(
        ['Transações Detalhadas'],
        ['Data', 'Tipo', 'Cliente', 'Descrição', 'Valor', 'Forma de Pagamento', 'Status'],
        ...transactions.map((t) => [
          formatDate(t.date), TYPE_LABELS[t.type] ?? t.type, t.customerName, t.description,
          formatCurrency(t.amount), METHOD_LABELS[t.method] ?? t.method, t.status === 'PAID' ? 'Pago' : (t.status ?? 'Pago'),
        ]),
      )

      downloadCsv(rows, `financeiro-${startDate}-a-${endDate}.csv`)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao exportar planilha')
    } finally {
      setExporting(false)
    }
  }

  function applyQuickPeriod(p: QuickPeriod) {
    setQuickPeriod(p)
    if (p !== 'custom') {
      const { start, end } = getPeriodDates(p)
      setStartDate(start)
      setEndDate(end)
    }
  }

  function pctChange(curr: number, prev: number): string | null {
    if (!prev) return null
    const pct = ((curr - prev) / prev) * 100
    return `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`
  }

  function deltaColor(curr: number, prev: number, invertSign = false): string {
    const up = curr >= prev
    return (up !== invertSign) ? 'text-tone-green-fg' : 'text-tone-red-fg'
  }

  const summaryCards = [
    {
      label: 'Entradas', value: formatCurrency(summary?.total ?? 0), color: 'text-fg', cardClass: '',
      delta: pctChange(summary?.total ?? 0, prevSummary?.total ?? 0),
      deltaColor: deltaColor(summary?.total ?? 0, prevSummary?.total ?? 0),
    },
    {
      label: 'Recebido', value: formatCurrency(summary?.received ?? 0), color: 'text-tone-green-fg', cardClass: '',
      delta: pctChange(summary?.received ?? 0, prevSummary?.received ?? 0),
      deltaColor: deltaColor(summary?.received ?? 0, prevSummary?.received ?? 0),
    },
    {
      label: 'A receber', value: formatCurrency(summary?.pending ?? 0), color: 'text-tone-red-fg', cardClass: '',
      delta: pctChange(summary?.pending ?? 0, prevSummary?.pending ?? 0),
      deltaColor: deltaColor(summary?.pending ?? 0, prevSummary?.pending ?? 0, true),
    },
    {
      label: 'Transações', value: summary?.paymentCount ?? 0, color: 'text-link', cardClass: '',
      delta: pctChange(summary?.paymentCount ?? 0, prevSummary?.paymentCount ?? 0),
      deltaColor: deltaColor(summary?.paymentCount ?? 0, prevSummary?.paymentCount ?? 0),
    },
  ]

  return (
    <>
      <div className="flex flex-col gap-6">
        <Card>
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-fg-muted">Período</span>
              <div className="flex gap-2 flex-wrap">
                {(['today', 'week', 'month', 'quarter', 'custom'] as const).map((p) => (
                  <button
                    key={p}
                    onClick={() => applyQuickPeriod(p)}
                    disabled={loading}
                    className={`px-3 py-1.5 rounded-full text-sm font-semibold italic transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                      quickPeriod === p
                        ? 'bg-fg text-background'
                        : 'bg-surface border border-border text-fg-muted hover:bg-surface-hover'
                    }`}
                  >
                    {p === 'today' ? 'Hoje' : p === 'week' ? 'Semana' : p === 'month' ? 'Mês' : p === 'quarter' ? 'Trimestre' : 'Personalizado'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-end gap-3 flex-wrap">
              <DatePicker label="De" value={startDate} onChange={(e) => { setStartDate(e.target.value); setQuickPeriod('custom') }} disabled={loading} className="w-36" />
              <DatePicker label="Até" value={endDate} onChange={(e) => { setEndDate(e.target.value); setQuickPeriod('custom') }} disabled={loading} className="w-36" />
              <Button variant="secondary" onClick={load} disabled={loading}>Filtrar</Button>
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-fg-muted">Origem</span>
              <div className="flex gap-2 flex-wrap">
                {([['courts', 'Quadras'], ['bar', 'Bar'], ['rentals', 'Mensalistas'], ['all', 'Tudo']] as const).map(([val, label]) => (
                  <button
                    key={val}
                    onClick={() => setSource(val)}
                    disabled={loading}
                    className={`px-3 py-1.5 rounded-full text-sm font-semibold italic transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                      source === val
                        ? 'bg-fg text-background'
                        : 'bg-surface border border-border text-fg-muted hover:bg-surface-hover'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <Button variant="secondary" onClick={handleExport} loading={exporting} disabled={loading} className="ml-auto">
              <Download size={15} /> Exportar Planilha
            </Button>
          </div>
        </Card>

        {loading ? (
          <div className="flex justify-center py-16"><Spinner size="lg" className="text-orange-500" /></div>
        ) : (
          <>
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
              {summaryCards.map((c) => (
                <Card key={c.label} className={c.cardClass}>
                  <p className="text-xs text-fg-muted mb-1">{c.label}</p>
                  <p className={`text-xl sm:text-2xl font-extrabold italic tracking-tight ${c.color}`}>{c.value}</p>
                  {c.delta && (
                    <p className={`text-xs mt-1 font-medium ${c.deltaColor}`}>
                      {c.delta} vs. período anterior
                    </p>
                  )}
                </Card>
              ))}
            </div>

            <Card>
              <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
                <h2 className="text-base font-bold italic text-fg">Receita Diária</h2>
                {source === 'all' && (
                  <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-xs text-fg-muted">
                    <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-primary-500" />Quadras</span>
                    <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-chart-2" />Mensalistas</span>
                    <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-chart-3" />Bar</span>
                  </div>
                )}
              </div>
              {daily.length === 0 ? (
                <p className="text-sm text-fg-muted text-center py-10">Sem dados no período selecionado</p>
              ) : source === 'all' ? (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={stacked}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgb(var(--border))" />
                    <XAxis dataKey="date" tickFormatter={(d) => formatDate(d, 'dd/MM')} tick={{ fontSize: 11 }} />
                    <YAxis tickFormatter={(v: number) => formatCurrencyAxis(v)} tick={{ fontSize: 11 }} width={55} />
                    <Tooltip
                      formatter={(v, n) => [formatCurrency(Number(v)), n]}
                      labelFormatter={(l) => formatDate(l as string)}
                    />
                    <Bar dataKey="courts" name="Quadras" stackId="r" fill="rgb(var(--primary))" />
                    <Bar dataKey="rentals" name="Mensalistas" stackId="r" fill="rgb(var(--c2))" />
                    <Bar dataKey="bar" name="Bar" stackId="r" fill="rgb(var(--c3))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={daily}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgb(var(--border))" />
                    <XAxis dataKey="date" tickFormatter={(d) => formatDate(d, 'dd/MM')} tick={{ fontSize: 11 }} />
                    <YAxis tickFormatter={(v: number) => formatCurrencyAxis(v)} tick={{ fontSize: 11 }} width={55} />
                    <Tooltip formatter={(v) => [formatCurrency(Number(v)), 'Receita']} labelFormatter={(l) => formatDate(l as string)} />
                    <Bar
                      dataKey="revenue"
                      fill={source === 'rentals' ? 'rgb(var(--c2))' : source === 'bar' ? 'rgb(var(--c3))' : 'rgb(var(--primary))'}
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Card>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              {(source === 'courts' || source === 'all') && (
                <Card>
                  <h2 className="text-base font-bold italic text-fg mb-4">Receita por Quadra</h2>
                  {byCourt.length === 0 ? (
                    <p className="text-sm text-fg-muted text-center py-8">Sem dados</p>
                  ) : (
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart data={byCourt} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="rgb(var(--border))" />
                        <XAxis type="number" tickFormatter={(v: number) => formatCurrencyAxis(v)} tick={{ fontSize: 11 }} />
                        <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={120} />
                        <Tooltip formatter={(v) => [formatCurrency(Number(v)), 'Receita']} />
                        <Bar dataKey="revenue" fill="rgb(var(--primary))" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </Card>
              )}

              <Card>
                <h2 className="text-base font-bold italic text-fg mb-4">De onde vem</h2>
                {byMethod.length === 0 ? (
                  <p className="text-sm text-fg-muted text-center py-8">Sem dados no período</p>
                ) : (
                  <ul className="flex flex-col gap-3">
                    {(() => {
                      const totalMethods = byMethod.reduce((acc, m) => acc + m.revenue, 0) || 1
                      return byMethod.map((m, i) => {
                        const pct = (m.revenue / totalMethods) * 100
                        return (
                          <li key={i} className="flex flex-col gap-1">
                            <div className="flex items-baseline justify-between gap-2 text-sm">
                              <span className="font-semibold text-fg">{METHOD_LABELS[m.method ?? ''] ?? (m.method || 'Outro')}</span>
                              <span className="text-fg">
                                <span className="font-bold italic">{formatCurrency(m.revenue)}</span>
                                <span className="text-xs text-fg-muted"> · {pct.toFixed(0)}% · {m.count} transações</span>
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-surface-hover overflow-hidden">
                              <div className="h-full rounded-full bg-primary-500" style={{ width: `${pct}%` }} />
                            </div>
                          </li>
                        )
                      })
                    })()}
                  </ul>
                )}
              </Card>
            </div>

            {source === 'bar' && barStats && (
              <div className="flex flex-col gap-6">
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                  <Card>
                    <h2 className="text-base font-bold italic text-fg mb-4">Produtos Mais Vendidos</h2>
                    {barStats.topProducts.length === 0 ? (
                      <p className="text-sm text-fg-muted text-center py-8">Sem dados no período</p>
                    ) : (
                      <ResponsiveContainer width="100%" height={220}>
                        <BarChart data={barStats.topProducts} layout="vertical">
                          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="rgb(var(--border))" />
                          <XAxis type="number" tick={{ fontSize: 11 }} />
                          <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={110} />
                          <Tooltip formatter={(v) => [`${v} un.`, 'Qtd']} />
                          <Bar dataKey="quantity" fill="rgb(var(--primary))" radius={[0, 4, 4, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </Card>
                </div>

                <Card>
                  <h2 className="text-base font-bold italic text-fg mb-4">Maior Margem de Lucro (produtos vendidos no período)</h2>
                  {barStats.byMargin.length === 0 ? (
                    <p className="text-sm text-fg-muted text-center py-8">Sem dados no período</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border">
                            <th className="text-left py-2 pr-4 text-[11px] font-semibold italic text-fg-muted uppercase tracking-[.05em]">#</th>
                            <th className="text-left py-2 pr-4 text-[11px] font-semibold italic text-fg-muted uppercase tracking-[.05em]">Produto</th>
                            <th className="text-right py-2 pr-4 text-[11px] font-semibold italic text-fg-muted uppercase tracking-[.05em]">Custo</th>
                            <th className="text-right py-2 pr-4 text-[11px] font-semibold italic text-fg-muted uppercase tracking-[.05em]">Venda</th>
                            <th className="text-right py-2 pr-4 text-[11px] font-semibold italic text-fg-muted uppercase tracking-[.05em]">Qtd</th>
                            <th className="text-right py-2 text-[11px] font-semibold italic text-fg-muted uppercase tracking-[.05em]">Margem</th>
                          </tr>
                        </thead>
                        <tbody>
                          {barStats.byMargin.map((p, i) => (
                            <tr key={p.productId} className="border-b border-divider hover:bg-surface-hover transition-colors">
                              <td className="py-2 pr-4 text-fg-muted font-mono text-xs">{i + 1}</td>
                              <td className="py-2 pr-4 font-medium text-fg">{p.name}</td>
                              <td className="py-2 pr-4 text-right text-fg-muted">{formatCurrency(p.costPrice)}</td>
                              <td className="py-2 pr-4 text-right text-fg-muted">{formatCurrency(p.salePrice)}</td>
                              <td className="py-2 pr-4 text-right text-fg-muted">{p.quantity}</td>
                              <td className="py-2 text-right">
                                <span className={`inline-flex items-center gap-1 font-semibold ${p.margin >= 50 ? 'text-tone-green-fg' : p.margin >= 20 ? 'text-link' : p.margin >= 0 ? 'text-tone-red-fg' : 'text-tone-red-fg'}`}>
                                  {p.margin < 0 && <AlertTriangle size={12} />}
                                  {p.margin.toFixed(1)}%
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>
              </div>
            )}
          </>
        )}
      </div>
    </>
  )
}

type FinancialTab = 'receitas' | 'lancamentos' | 'despesas'

const TABS: { key: FinancialTab; label: string }[] = [
  { key: 'receitas', label: 'Receitas' },
  { key: 'lancamentos', label: 'Lançamentos' },
  { key: 'despesas', label: 'Despesas fixas' },
]

export default function FinancialPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')
  const tab: FinancialTab = tabParam === 'despesas' || tabParam === 'lancamentos' ? tabParam : 'receitas'

  function selectTab(next: FinancialTab) {
    setSearchParams(next === 'receitas' ? {} : { tab: next }, { replace: true })
  }

  return (
    <Layout title="Financeiro">
      <div className="flex flex-col gap-6">
        <div className="inline-flex gap-0.5 p-1 rounded-full border border-border bg-surface self-start max-w-full overflow-x-auto" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => selectTab(t.key)}
              className={`px-4 shrink-0 whitespace-nowrap h-8 text-[13px] font-medium rounded-full transition-colors ${
                tab === t.key
                  ? 'bg-surface-hover text-fg font-semibold'
                  : 'text-fg-muted hover:text-fg'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tab === 'receitas' ? <RevenueView /> : tab === 'lancamentos' ? <ManualEntriesTab /> : <FixedExpensesTab />}
      </div>
    </Layout>
  )
}

import { useEffect, useState, useCallback } from 'react'
import toast from 'react-hot-toast'
import { Modal } from '../../components/ui/Modal'
import { Badge } from '../../components/ui/Badge'
import { Spinner } from '../../components/ui/Spinner'
import * as barApi from '../../api/bar.api'
import type { OrdersReport, OrdersReportFilters, OrdersReportStatus } from '../../types/bar'
import { formatCurrency } from '../../utils/format'
import { formatDate } from '../../utils/date'
import { METHOD_LABELS } from '../../constants/shared'
import { errMsg } from '../../utils/apiError'

// Relatório de comandas (Comandas → Relatório): todos os filtros, sem
// exportação. Mostra quem deve, quanto e o histórico de recebimentos.

const STATUS_LABELS: Record<OrdersReportStatus, string> = {
  OPEN: 'Aberta',
  PARTIAL: 'Paga em parte',
  CLOSED: 'Paga',
  CANCELLED: 'Cancelada',
}

const STATUS_VARIANTS: Record<OrdersReportStatus, 'sky' | 'yellow' | 'green' | 'red'> = {
  OPEN: 'sky',
  PARTIAL: 'yellow',
  CLOSED: 'green',
  CANCELLED: 'red',
}

const PAYMENT_METHODS = ['CASH', 'PIX', 'CREDIT_CARD', 'DEBIT_CARD', 'TRANSFER']

const inputClass =
  'w-full h-9 rounded-lg border border-border px-2.5 text-sm bg-surface text-fg outline-none focus:border-primary-500'
const labelClass = 'text-xs font-medium text-fg-muted block mb-1'

function isoLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function defaultFilters(): OrdersReportFilters {
  const now = new Date()
  return {
    startDate: isoLocal(new Date(now.getFullYear(), now.getMonth(), 1)),
    endDate: isoLocal(now),
  }
}

interface OrdersReportModalProps {
  open: boolean
  onClose: () => void
  onOpenOrder: (orderId: string) => void
}

export function OrdersReportModal({ open, onClose, onOpenOrder }: OrdersReportModalProps) {
  const [filters, setFilters] = useState<OrdersReportFilters>(defaultFilters)
  const [report, setReport] = useState<OrdersReport | null>(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async (f: OrdersReportFilters) => {
    setLoading(true)
    try {
      setReport(await barApi.getOrdersReport(f))
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao carregar o relatório')
    } finally {
      setLoading(false)
    }
  }, [])

  // Recarrega a cada filtro alterado (com um pequeno atraso no texto do cliente).
  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => load(filters), 300)
    return () => clearTimeout(t)
  }, [open, filters, load])

  function set<K extends keyof OrdersReportFilters>(key: K, value: OrdersReportFilters[K]) {
    setFilters((prev) => ({ ...prev, [key]: value }))
  }

  const s = report?.summary

  return (
    <Modal open={open} onClose={onClose} title="Relatório de comandas" size="xl">
      <div className="flex flex-col gap-4">
        {/* Filtros */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
          <div>
            <label className={labelClass}>De</label>
            <input type="date" value={filters.startDate ?? ''} onChange={(e) => set('startDate', e.target.value || undefined)} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Até</label>
            <input type="date" value={filters.endDate ?? ''} onChange={(e) => set('endDate', e.target.value || undefined)} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Status</label>
            <select value={filters.status ?? ''} onChange={(e) => set('status', (e.target.value || undefined) as OrdersReportStatus | undefined)} className={inputClass}>
              <option value="">Todos</option>
              {(Object.keys(STATUS_LABELS) as OrdersReportStatus[]).map((k) => (
                <option key={k} value={k}>{STATUS_LABELS[k]}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Forma de pagamento</label>
            <select value={filters.paymentMethod ?? ''} onChange={(e) => set('paymentMethod', e.target.value || undefined)} className={inputClass}>
              <option value="">Todas</option>
              {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{METHOD_LABELS[m] ?? m}</option>)}
            </select>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className={labelClass}>Cliente</label>
            <input type="text" placeholder="Nome" value={filters.customer ?? ''} onChange={(e) => set('customer', e.target.value || undefined)} className={inputClass} />
          </div>
          <label className="flex items-center gap-2 h-9 cursor-pointer col-span-2 sm:col-span-1">
            <input
              type="checkbox" checked={!!filters.onlyWithBalance}
              onChange={(e) => set('onlyWithBalance', e.target.checked || undefined)}
              className="w-4 h-4 rounded accent-orange-500"
            />
            <span className="text-xs text-fg">Só com saldo em aberto</span>
          </label>
        </div>

        {/* Resumo */}
        {s && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Comandas', value: String(s.count) },
              { label: 'Valor total', value: formatCurrency(s.total) },
              { label: 'Recebido', value: formatCurrency(s.received) },
              { label: 'Em aberto', value: formatCurrency(s.openBalance), highlight: s.openBalance > 0 },
            ].map((c) => (
              <div key={c.label} className="rounded-xl border border-border bg-surface px-4 py-3">
                <p className="text-xs text-fg-muted">{c.label}</p>
                <p className={`text-lg font-extrabold italic ${c.highlight ? 'text-tone-amber-fg' : 'text-fg'}`}>{c.value}</p>
              </div>
            ))}
          </div>
        )}
        {s && s.adjustments !== 0 && (
          <p className="text-xs text-fg-muted -mt-2">
            Acréscimos e descontos no período: {s.adjustments > 0 ? '+' : '−'} {formatCurrency(Math.abs(s.adjustments))}
          </p>
        )}

        {/* Lista */}
        {loading && !report ? (
          <div className="flex justify-center py-10"><Spinner size="lg" className="text-primary-500" /></div>
        ) : !report || report.orders.length === 0 ? (
          <p className="text-sm text-fg-muted text-center py-10">Nenhuma comanda com esses filtros.</p>
        ) : (
          <div className={`rounded-xl border border-border overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm">
              <thead className="bg-surface-hover text-xs text-fg-muted">
                <tr>
                  <th className="text-left font-semibold px-3 py-2">#</th>
                  <th className="text-left font-semibold px-3 py-2">Cliente</th>
                  <th className="text-left font-semibold px-3 py-2">Data</th>
                  <th className="text-left font-semibold px-3 py-2">Status</th>
                  <th className="text-right font-semibold px-3 py-2">Total</th>
                  <th className="text-right font-semibold px-3 py-2">Recebido</th>
                  <th className="text-right font-semibold px-3 py-2">Saldo</th>
                  <th className="text-left font-semibold px-3 py-2">Recebimentos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider">
                {report.orders.map((o) => (
                  <tr key={o.id} onClick={() => onOpenOrder(o.id)} className="cursor-pointer hover:bg-surface-hover">
                    <td className="px-3 py-2 font-bold italic text-fg">{o.number}</td>
                    <td className="px-3 py-2 text-fg max-w-[180px] truncate">{o.customerName}</td>
                    <td className="px-3 py-2 text-fg-muted whitespace-nowrap">{formatDate(o.createdAt)}</td>
                    <td className="px-3 py-2"><Badge label={STATUS_LABELS[o.status]} variant={STATUS_VARIANTS[o.status]} /></td>
                    <td className="px-3 py-2 text-right text-fg whitespace-nowrap">
                      {formatCurrency(o.total)}
                      {o.adjustment !== 0 && (
                        <span className="block text-[11px] text-fg-muted">
                          {o.adjustment > 0 ? 'acréscimo' : 'desconto'} {formatCurrency(Math.abs(o.adjustment))}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right text-fg whitespace-nowrap">{formatCurrency(o.paidAmount)}</td>
                    <td className={`px-3 py-2 text-right whitespace-nowrap font-semibold ${o.balance > 0 ? 'text-tone-amber-fg' : 'text-fg-muted'}`}>
                      {formatCurrency(o.balance)}
                    </td>
                    <td className="px-3 py-2 text-xs text-fg-muted">
                      {o.payments.length === 0
                        ? '—'
                        : o.payments.map((p) => `${METHOD_LABELS[p.paymentMethod] ?? p.paymentMethod} ${formatCurrency(p.amount)}`).join(' · ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Modal>
  )
}

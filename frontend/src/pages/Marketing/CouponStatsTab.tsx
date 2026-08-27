import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Ticket, TrendingUp, Wallet, Percent } from 'lucide-react'
import { Spinner } from '../../components/ui/Spinner'
import { Badge } from '../../components/ui/Badge'
import { EmptyState } from '../../components/ui/EmptyState'
import * as marketingApi from '../../api/marketing.api'
import type { CouponStats } from '../../api/marketing.api'
import { formatCurrency } from '../../utils/format'
import { formatDate } from '../../utils/date'

const STATUS_LABEL: Record<string, { label: string; status: string }> = {
  ACTIVE: { label: 'Ativo', status: 'active' },
  INACTIVE: { label: 'Inativo', status: 'inactive' },
  EXPIRED: { label: 'Expirado', status: 'inactive' },
  EXHAUSTED: { label: 'Esgotado', status: 'inactive' },
}

function StatTile({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl p-4 flex items-center gap-3">
      <div className="w-10 h-10 rounded-xl bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-xs text-gray-400 dark:text-gray-500">{label}</p>
        <p className="text-lg font-bold text-gray-900 dark:text-gray-100 truncate">{value}</p>
      </div>
    </div>
  )
}

export function CouponStatsTab() {
  const [stats, setStats] = useState<CouponStats | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    marketingApi.getCouponStats()
      .then(setStats)
      .catch(() => toast.error('Erro ao carregar estatísticas de cupons'))
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return <div className="flex justify-center py-12"><Spinner size="lg" className="text-orange-500" /></div>
  }

  if (!stats || stats.coupons.length === 0) {
    return (
      <EmptyState
        icon={<Ticket size={44} />}
        title="Nenhum cupom cadastrado ainda"
        description="As estatísticas de uso aparecem aqui assim que os clientes começarem a usar seus cupons."
      />
    )
  }

  const { coupons, totals } = stats

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile icon={<Ticket size={18} />} label="Cupons ativos" value={`${totals.activeCoupons}/${totals.totalCoupons}`} />
        <StatTile icon={<TrendingUp size={18} />} label="Agendamentos com cupom" value={String(totals.totalBookingsWithCoupon)} />
        <StatTile icon={<Percent size={18} />} label="Desconto total concedido" value={formatCurrency(totals.totalDiscountGiven)} />
        <StatTile icon={<Wallet size={18} />} label="Faturamento com cupom" value={formatCurrency(totals.totalRevenueWithCoupon)} />
      </div>

      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 dark:border-gray-800 text-left text-xs text-gray-400 dark:text-gray-500 uppercase">
                <th className="px-4 py-3 font-medium">Cupom</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Agendamentos</th>
                <th className="px-4 py-3 font-medium text-right">Desconto dado</th>
                <th className="px-4 py-3 font-medium text-right">Faturamento gerado</th>
                <th className="px-4 py-3 font-medium">Validade</th>
              </tr>
            </thead>
            <tbody>
              {coupons.map((c) => (
                <tr key={c.id} className="border-b border-gray-50 dark:border-gray-800/60 last:border-0">
                  <td className="px-4 py-3">
                    <span className="font-mono font-bold tracking-wide text-gray-900 dark:text-gray-100">{c.code}</span>
                    <span className="ml-2 text-xs text-gray-400">{c.discountPercent}%</span>
                  </td>
                  <td className="px-4 py-3">
                    <Badge label={STATUS_LABEL[c.status]?.label ?? c.status} status={STATUS_LABEL[c.status]?.status} />
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-gray-900 dark:text-gray-100">
                    {c.bookingsCount}
                    {c.maxUses != null && <span className="text-gray-400 font-normal"> /{c.maxUses}</span>}
                  </td>
                  <td className="px-4 py-3 text-right text-green-600 dark:text-green-400 font-medium">
                    {c.totalDiscountGiven > 0 ? `− ${formatCurrency(c.totalDiscountGiven)}` : '—'}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-gray-900 dark:text-gray-100">
                    {c.totalRevenue > 0 ? formatCurrency(c.totalRevenue) : '—'}
                  </td>
                  <td className="px-4 py-3 text-gray-500 dark:text-gray-400 text-xs">
                    {c.expiresAt ? formatDate(c.expiresAt) : 'Sem expiração'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

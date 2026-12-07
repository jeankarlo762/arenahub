import { useEffect, useState } from 'react'
import { Ticket, Megaphone, BarChart2 } from 'lucide-react'
import { Layout } from '../../components/layout/Layout'
import { CouponsTab } from './CouponsTab'
import { PromotionsTab } from './PromotionsTab'
import { CouponStatsTab } from './CouponStatsTab'
import { useFeatureFlags } from '../../hooks/useFeatureFlags'

const ALL_TABS = [
  { key: 'coupons', label: 'Cupons', icon: Ticket, flag: 'marketing_coupons' as const },
  { key: 'promotions', label: 'Promoções', icon: Megaphone, flag: 'marketing_promotions' as const },
  { key: 'stats', label: 'Estatísticas', icon: BarChart2, flag: null },
]

type Tab = (typeof ALL_TABS)[number]['key']

export default function MarketingPage() {
  const { flags } = useFeatureFlags()
  const TABS = ALL_TABS.filter((t) => !t.flag || flags[t.flag])
  const [activeTab, setActiveTab] = useState<Tab>('coupons')

  useEffect(() => {
    if (!TABS.some((t) => t.key === activeTab)) setActiveTab(TABS[0]?.key ?? 'coupons')
  }, [TABS, activeTab])

  return (
    <Layout title="Marketing" subtitle="Cupons e promoções do link de reserva">
      <div className="flex flex-col gap-6">
        <div className="max-w-full max-sm:overflow-x-auto max-sm:[scrollbar-width:none] max-sm:[&::-webkit-scrollbar]:hidden">
        <div className="inline-flex gap-0.5 p-1 rounded-full border border-border bg-surface w-max">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`flex items-center gap-1.5 px-3.5 sm:px-4 h-8 text-[13px] font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
                activeTab === t.key
                  ? 'bg-surface-hover text-fg font-semibold'
                  : 'text-fg-muted hover:text-fg'
              }`}
            >
              <t.icon size={14} /> {t.label}
            </button>
          ))}
        </div>
        </div>

        {activeTab === 'coupons' && <CouponsTab />}
        {activeTab === 'promotions' && <PromotionsTab />}
        {activeTab === 'stats' && <CouponStatsTab />}
      </div>
    </Layout>
  )
}

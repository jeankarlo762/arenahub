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
    <Layout title="Marketing">
      <div className="flex flex-col gap-6">
        <div className="max-w-full max-sm:overflow-x-auto max-sm:[scrollbar-width:none] max-sm:[&::-webkit-scrollbar]:hidden">
        <div className="flex gap-1 border-b border-border w-max min-w-full">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`flex items-center gap-1.5 px-3 sm:px-4 py-2.5 text-sm font-semibold italic border-b-2 -mb-px transition-colors whitespace-nowrap shrink-0 ${
                activeTab === t.key
                  ? 'border-primary-500 text-link'
                  : 'border-transparent text-fg-muted hover:text-fg'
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

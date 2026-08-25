import { useState } from 'react'
import { Ticket, Megaphone } from 'lucide-react'
import { Layout } from '../../components/layout/Layout'
import { CouponsTab } from './CouponsTab'
import { PromotionsTab } from './PromotionsTab'

const TABS = [
  { key: 'coupons', label: 'Cupons', icon: Ticket },
  { key: 'promotions', label: 'Promoções', icon: Megaphone },
] as const

type Tab = (typeof TABS)[number]['key']

export default function MarketingPage() {
  const [activeTab, setActiveTab] = useState<Tab>('coupons')

  return (
    <Layout title="Marketing">
      <div className="flex flex-col gap-6">
        <div className="flex gap-1 border-b border-gray-200 dark:border-gray-700">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
                activeTab === t.key
                  ? 'border-orange-500 text-orange-600'
                  : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              <t.icon size={14} /> {t.label}
            </button>
          ))}
        </div>

        {activeTab === 'coupons' && <CouponsTab />}
        {activeTab === 'promotions' && <PromotionsTab />}
      </div>
    </Layout>
  )
}

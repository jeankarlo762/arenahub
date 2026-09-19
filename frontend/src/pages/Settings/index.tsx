import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { MapPin, DollarSign, Users, Plug, AlertTriangle, Clock3, Sliders } from 'lucide-react'
import { Layout } from '../../components/layout/Layout'
import { UsersTab } from './UsersTab'
import { CourtsConfigTab } from './CourtsConfigTab'
import { CourtsManageSection } from './CourtsManageSection'
import { PaymentFeesTab } from './PaymentFeesTab'
import { IntegrationsTab } from './IntegrationsTab'
import { SchedulesTab } from './SchedulesTab'
import { AlertsTab } from './AlertsTab'
import { GeneralTab } from './GeneralTab'
import * as alertsApi from '../../api/alerts.api'

// A rota /settings já é RequireAdmin (ver App.tsx), então todas as abas
// abaixo são, na prática, admin-only — sem distinção por aba.
// "Faixas de horário" foi removida — Horários tem Dias da semana (quando o
// estabelecimento atende) e Turnos (horário/preço dentro de cada dia aberto).
const ALL_TABS = [
  { key: 'general', label: 'Geral', icon: Sliders },
  { key: 'courts', label: 'Quadras', icon: MapPin },
  { key: 'schedules', label: 'Horários', icon: Clock3 },
  { key: 'financial', label: 'Financeiro', icon: DollarSign },
  { key: 'users', label: 'Usuários', icon: Users },
  { key: 'integrations', label: 'Integrações', icon: Plug },
  { key: 'alerts', label: 'Alertas', icon: AlertTriangle },
] as const

type Tab = (typeof ALL_TABS)[number]['key']

const TAB_KEYS = ALL_TABS.map((t) => t.key)

export default function SettingsPage() {
  // Permite abrir direto numa aba específica via link (?tab=schedules) —
  // usado pelo atalho "editar em Configurações" na Landing Page.
  const [searchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')
  const initialTab = (TAB_KEYS as readonly string[]).includes(tabParam ?? '') ? (tabParam as Tab) : 'courts'
  const [activeTab, setActiveTab] = useState<Tab>(initialTab)
  const [courtsReload, setCourtsReload] = useState(0)
  const [alertsCount, setAlertsCount] = useState(0)

  useEffect(() => {
    alertsApi.listAlerts().then((a) => setAlertsCount(a.length)).catch(() => {})
  }, [activeTab])

  return (
    <Layout title="Configurações">
      <div className="flex flex-col gap-6">
        <div className="flex gap-1 border-b border-gray-200 dark:border-gray-700">
          {ALL_TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`relative flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
                activeTab === t.key
                  ? 'border-orange-500 text-orange-600'
                  : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              <t.icon size={14} /> {t.label}
              {t.key === 'alerts' && alertsCount > 0 && (
                <span className="min-w-[16px] h-4 px-1 bg-orange-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center leading-none">
                  {alertsCount > 9 ? '9+' : alertsCount}
                </span>
              )}
            </button>
          ))}
        </div>

        {activeTab === 'general' && <GeneralTab />}
        {activeTab === 'courts' && (
          <div className="flex flex-col gap-4">
            <CourtsManageSection onChange={() => setCourtsReload((n) => n + 1)} />
            <CourtsConfigTab reloadSignal={courtsReload} />
          </div>
        )}
        {activeTab === 'schedules' && <SchedulesTab />}
        {activeTab === 'financial' && <PaymentFeesTab />}
        {activeTab === 'users' && <UsersTab />}
        {activeTab === 'integrations' && <IntegrationsTab />}
        {activeTab === 'alerts' && <AlertsTab />}
      </div>
    </Layout>
  )
}
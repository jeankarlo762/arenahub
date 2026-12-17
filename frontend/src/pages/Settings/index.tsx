import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { MapPin, DollarSign, Users, Plug, AlertTriangle, Clock3, Sliders, MessageCircle, Store } from 'lucide-react'
import { Layout } from '../../components/layout/Layout'
import { UsersTab } from './UsersTab'
import { CourtsConfigTab } from './CourtsConfigTab'
import { CourtsManageSection } from './CourtsManageSection'
import { PaymentFeesTab } from './PaymentFeesTab'
import { IntegrationsTab } from './IntegrationsTab'
import { SchedulesTab } from './SchedulesTab'
import { AlertsTab } from './AlertsTab'
import { GeneralTab } from './GeneralTab'
import { EstablishmentTab } from './EstablishmentTab'
import { MessagesTab } from './MessagesTab'
import * as alertsApi from '../../api/alerts.api'

// A rota /settings já é RequireAdmin (ver App.tsx), então todas as abas
// abaixo são, na prática, admin-only — sem distinção por aba.
// "Faixas de horário" foi removida — Horários tem Dias da semana (quando o
// estabelecimento atende) e Turnos (horário/preço dentro de cada dia aberto).
const ALL_TABS = [
  { key: 'general', label: 'Geral', icon: Sliders },
  { key: 'establishment', label: 'Estabelecimento', icon: Store },
  { key: 'courts', label: 'Quadras', icon: MapPin },
  { key: 'schedules', label: 'Horários', icon: Clock3 },
  { key: 'financial', label: 'Financeiro', icon: DollarSign },
  { key: 'users', label: 'Usuários', icon: Users },
  { key: 'messages', label: 'Mensagens', icon: MessageCircle },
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
    <Layout title="Configurações" subtitle="Cada opção liga ou desliga um comportamento do sistema">
      <div className="flex flex-col md:flex-row gap-5 md:gap-6 items-start">
        <nav className="w-full md:w-56 shrink-0 bg-surface border border-border rounded-xl shadow-card p-2 flex md:flex-col gap-1 overflow-x-auto md:overflow-visible">
          {ALL_TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`flex items-center gap-2.5 px-3 h-10 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors ${
                activeTab === t.key
                  ? 'bg-primary-500 text-white'
                  : 'text-fg-muted hover:bg-surface-hover hover:text-fg'
              }`}
            >
              <t.icon size={16} /> {t.label}
              {t.key === 'alerts' && alertsCount > 0 && (
                <span className="ml-auto min-w-[18px] h-[18px] px-1 bg-tone-red-bg text-tone-red-fg text-[10px] font-bold rounded-full flex items-center justify-center leading-none">
                  {alertsCount > 9 ? '9+' : alertsCount}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="flex-1 min-w-0 w-full flex flex-col gap-5">
        {activeTab === 'general' && <GeneralTab />}
        {activeTab === 'establishment' && <EstablishmentTab />}
        {activeTab === 'courts' && (
          <div className="flex flex-col gap-4">
            <CourtsManageSection onChange={() => setCourtsReload((n) => n + 1)} />
            <CourtsConfigTab reloadSignal={courtsReload} />
          </div>
        )}
        {activeTab === 'schedules' && <SchedulesTab />}
        {activeTab === 'financial' && (
          // Recebedor Pix (link público) oculto até o pagamento pelo link ser liberado.
          <div className="flex flex-col gap-6">
            <PaymentFeesTab />
          </div>
        )}
        {activeTab === 'users' && <UsersTab />}
        {activeTab === 'messages' && <MessagesTab />}
        {activeTab === 'integrations' && <IntegrationsTab />}
        {activeTab === 'alerts' && <AlertsTab />}
        </div>
      </div>
    </Layout>
  )
}
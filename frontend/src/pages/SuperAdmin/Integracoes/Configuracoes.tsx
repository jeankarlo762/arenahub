import { useState } from 'react'
import { Mail, Plug, CreditCard, MessageCircle, CalendarDays } from 'lucide-react'
import { SuperAdminLayout } from '../SuperAdminLayout'
import { cn } from '../../../utils/cn'
import { EmailContent } from '../Email'
import { ZapSignContent } from './ZapSign'
import { AsaasContent } from './Asaas'
import { WhatsAppCloudContent } from './WhatsAppCloud'
import { GoogleCalendarContent } from './GoogleCalendar'

type Tab = 'email' | 'zapsign' | 'asaas' | 'whatsapp' | 'google-calendar'

const TABS: { key: Tab; label: string; icon: typeof Mail }[] = [
  { key: 'email', label: 'E-mail', icon: Mail },
  { key: 'zapsign', label: 'ZapSign', icon: Plug },
  { key: 'asaas', label: 'Asaas', icon: CreditCard },
  { key: 'whatsapp', label: 'WhatsApp Cloud', icon: MessageCircle },
  { key: 'google-calendar', label: 'Google Calendar', icon: CalendarDays },
]

export default function IntegracoesConfiguracoesPage() {
  const [tab, setTab] = useState<Tab>('email')

  return (
    <SuperAdminLayout title="Configurações" subtitle="Integrações usadas pela plataforma (e-mail, assinatura, pagamentos, WhatsApp, agenda)">
      <div className="flex flex-col gap-6">
        <div className="flex gap-1 overflow-x-auto scroll-x border-b border-gray-200 dark:border-gray-700">
          {TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={cn(
                'shrink-0 flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors',
                tab === key
                  ? 'border-orange-500 text-orange-600 dark:text-orange-400'
                  : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300',
              )}
            >
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>

        <div className="max-w-2xl">
          {tab === 'email' && <EmailContent />}
          {tab === 'zapsign' && <ZapSignContent />}
          {tab === 'asaas' && <AsaasContent />}
          {tab === 'whatsapp' && <WhatsAppCloudContent />}
          {tab === 'google-calendar' && <GoogleCalendarContent />}
        </div>
      </div>
    </SuperAdminLayout>
  )
}

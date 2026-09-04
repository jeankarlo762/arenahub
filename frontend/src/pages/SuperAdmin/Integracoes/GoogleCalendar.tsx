import { CalendarDays } from 'lucide-react'
import { SuperAdminLayout } from '../SuperAdminLayout'

export function GoogleCalendarContent() {
  return (
    <div className="bg-white rounded-xl border border-gray-200 flex flex-col items-center justify-center gap-3 py-16 text-gray-400">
      <CalendarDays size={40} className="opacity-30" />
      <p className="text-sm text-center max-w-sm">
        Integração com o Google Calendar ainda não foi construída — este é só
        o espaço reservado no menu. É um recurso à parte (OAuth + sincronização
        de agenda), a planejar quando você quiser priorizar.
      </p>
    </div>
  )
}

export default function GoogleCalendarPage() {
  return (
    <SuperAdminLayout title="Google Calendar" subtitle="Sincronização de agenda (em breve)">
      <GoogleCalendarContent />
    </SuperAdminLayout>
  )
}

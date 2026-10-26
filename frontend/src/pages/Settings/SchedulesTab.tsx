import { BusinessDaysSection } from './BusinessDaysSection'
import { CourtHoursSection } from './CourtHoursSection'

// Configurações → Horários: os Dias da semana em que a arena atende (vale pra
// todas as quadras) e, por quadra, a duração, o valor e as faixas de horário
// (Manhã, Tarde, Horário nobre, Noite…) — tudo de horário e preço num lugar só.
export function SchedulesTab() {
  return (
    <div className="flex flex-col gap-5">
      <BusinessDaysSection />
      <CourtHoursSection />
    </div>
  )
}

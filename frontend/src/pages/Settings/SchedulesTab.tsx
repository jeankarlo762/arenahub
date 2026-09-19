import { BusinessDaysSection } from './BusinessDaysSection'
import { ShiftsSection } from './ShiftsSection'

// Faixas de horário foram removidas — a aba Horários tem os Dias da semana
// (quando o estabelecimento atende, vale pra todas as quadras) e os Turnos
// (Manhã/Tarde/Noite, que definem os horários dentro de cada dia aberto).
export function SchedulesTab() {
  return (
    <div className="flex flex-col gap-5">
      <BusinessDaysSection />
      <ShiftsSection />
    </div>
  )
}

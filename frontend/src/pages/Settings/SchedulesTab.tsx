import { ShiftsSection } from './ShiftsSection'

// Horário de funcionamento por dia (Estabelecimento) e Faixas de horário
// foram removidos — a aba Horários agora só tem a configuração de Turnos
// (Manhã/Tarde/Noite), que vale para todas as quadras.
export function SchedulesTab() {
  return (
    <div className="flex flex-col gap-5">
      <ShiftsSection />
    </div>
  )
}

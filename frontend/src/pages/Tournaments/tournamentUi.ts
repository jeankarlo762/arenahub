import { parseISO, isValid, differenceInCalendarDays, startOfDay } from 'date-fns'
import type { Tournament, TournamentStatus } from '../../types/tournament'

export const MATCH_TYPE_LABELS: Record<string, string> = {
  INDIVIDUAL: 'Individual',
  DOUBLES: 'Duplas',
  TEAM: 'Equipes',
}

/** Etapas exibidas no stepper (CANCELLED fica fora do fluxo). */
export const STATUS_STEPS: { status: TournamentStatus; label: string }[] = [
  { status: 'DRAFT', label: 'Rascunho' },
  { status: 'OPEN', label: 'Inscrições abertas' },
  { status: 'IN_PROGRESS', label: 'Em andamento' },
  { status: 'FINISHED', label: 'Finalizado' },
]

/** Visual de cada status: pílula (fundo claro) + ponto colorido. */
export const STATUS_STYLE: Record<TournamentStatus, { label: string; pill: string; dot: string }> = {
  DRAFT: {
    label: 'Rascunho',
    pill: 'bg-tone-gray-bg text-tone-gray-fg',
    dot: 'bg-tone-gray-solid',
  },
  OPEN: {
    label: 'Inscrições abertas',
    pill: 'bg-tone-blue-bg text-tone-blue-fg',
    dot: 'bg-tone-blue-solid',
  },
  IN_PROGRESS: {
    label: 'Em andamento',
    pill: 'bg-tone-amber-bg text-tone-amber-fg',
    dot: 'bg-tone-amber-solid',
  },
  FINISHED: {
    label: 'Finalizado',
    pill: 'bg-tone-green-bg text-tone-green-fg',
    dot: 'bg-tone-green-solid',
  },
  CANCELLED: {
    label: 'Cancelado',
    pill: 'bg-tone-red-bg text-tone-red-fg',
    dot: 'bg-tone-red-solid',
  },
}

/** Cores de avatar (iniciais) — alternadas por posição. */
export const AVATAR_COLORS = [
  'bg-orange-500',
  'bg-tone-blue-solid',
  'bg-tone-amber-solid',
  'bg-tone-green-solid',
  'bg-tone-purple-solid',
  'bg-teal-700',
  'bg-tone-slate-solid',
]

export function initial(name: string): string {
  return (name || '?').trim().charAt(0).toUpperCase()
}

export function teamCount(t: Tournament): number {
  return t._count?.teams ?? t.teams?.length ?? 0
}

function toDate(s: string): Date | null {
  const d = parseISO(s)
  return isValid(d) ? d : null
}

/** Texto curto de contagem regressiva ("Começa em 5 dias", "Acontecendo agora"...). */
export function countdownLabel(t: Tournament): string {
  if (t.status === 'FINISHED') return 'Encerrado'
  if (t.status === 'CANCELLED') return 'Cancelado'
  const start = toDate(t.startDate)
  const end = toDate(t.endDate)
  if (!start) return ''
  const today = startOfDay(new Date())
  const days = differenceInCalendarDays(start, today)
  if (days > 1) return `Começa em ${days} dias`
  if (days === 1) return 'Começa amanhã'
  if (days === 0) return 'Começa hoje'
  if (end && differenceInCalendarDays(end, today) >= 0) return 'Acontecendo agora'
  return 'Data já passou'
}

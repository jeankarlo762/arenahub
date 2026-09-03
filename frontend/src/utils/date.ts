import { format, parseISO, isValid } from 'date-fns'
import { ptBR } from 'date-fns/locale'

export function formatDate(date: string | Date, pattern = 'dd/MM/yyyy'): string {
  const d = typeof date === 'string' ? parseISO(date) : date
  if (!isValid(d)) return '-'
  return format(d, pattern, { locale: ptBR })
}

export function formatDateTime(date: string | Date): string {
  return formatDate(date, "dd/MM/yyyy 'às' HH:mm")
}

export function toInputDate(date: string | Date): string {
  const d = typeof date === 'string' ? parseISO(date) : date
  if (!isValid(d)) return ''
  return format(d, 'yyyy-MM-dd')
}

export const DAY_NAMES = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

// Mesma checagem de sobreposição usada no backend (timesOverlap em
// backend/src/utils/date.ts) — usada nas telas de seleção de horário (link
// público e módulo de Quadras) pra impedir, na hora, que dois horários que
// colidem entre si sejam escolhidos juntos.
export function timesOverlap(start1: string, end1: string, start2: string, end2: string): boolean {
  const s1 = timeToMinutes(start1)
  const e1 = timeToMinutes(end1)
  const s2 = timeToMinutes(start2)
  const e2 = timeToMinutes(end2)
  return s1 < e2 && e1 > s2
}

// Um horário só é "encerrado" quando `dateStr` é hoje (fuso do navegador) e o
// início já passou — usa o relógio do navegador pra funcionar certo
// independente do fuso do servidor.
export function isSlotPast(dateStr: string, startTime: string): boolean {
  const now = new Date()
  if (dateStr !== toInputDate(now)) return false
  return timeToMinutes(startTime) <= now.getHours() * 60 + now.getMinutes()
}

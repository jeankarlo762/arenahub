import type { RentalSlot } from '../types/rental'
import { WEEKDAY_LABELS } from '../constants/shared'

// Mesma regra do backend (utils/rental-schedule.ts): um horário com
// `weekdays` vale só nesses dias; sem `weekdays`, em todos os dias do mensalista.
export function slotsForWeekday<T extends { weekdays?: number[] }>(weekdays: number[], slots: T[], weekday: number): T[] {
  if (!weekdays.includes(weekday)) return []
  return slots.filter((s) => !s.weekdays || s.weekdays.length === 0 || s.weekdays.includes(weekday))
}

// Valor de uma semana inteira do mensalista (cada dia com os seus horários).
export function weeklyRevenue(weekdays: number[], slots: RentalSlot[]): number {
  return weekdays.reduce(
    (sum, wd) => sum + slotsForWeekday(weekdays, slots, wd).reduce((s, sl) => s + (Number(sl.price) || 0), 0),
    0,
  )
}

// Agrupa os dias que têm a mesma grade: [{ days: 'Seg, Qua', slots: [...] }, ...].
export function scheduleGroups(weekdays: number[], slots: RentalSlot[]): { days: string; slots: RentalSlot[] }[] {
  const groups: { key: string; days: number[]; slots: RentalSlot[] }[] = []
  for (const wd of [...weekdays].sort((a, b) => a - b)) {
    const daySlots = slotsForWeekday(weekdays, slots, wd)
    const key = daySlots.map((s) => s.startTime).join('|')
    const g = groups.find((x) => x.key === key)
    if (g) g.days.push(wd)
    else groups.push({ key, days: [wd], slots: daySlots })
  }
  return groups.map((g) => ({ days: g.days.map((d) => WEEKDAY_LABELS[d]).join(', '), slots: g.slots }))
}

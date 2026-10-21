// Grade do mensalista: Rental.weekdays são os dias em que ele joga e
// Rental.slots os horários. Um horário pode trazer `weekdays` próprio pra
// valer só em parte desses dias (ex.: seg/qua 4 horários, ter/qui 2, sex 1).
// Sem `weekdays` (cadastros antigos), o horário vale em todos os dias.

export interface RentalSlotDays {
  weekdays?: number[] | null
}

// Horários que o mensalista ocupa num dia da semana.
export function slotsForWeekday<T extends RentalSlotDays>(weekdays: number[], slots: T[], weekday: number): T[] {
  if (!weekdays.includes(weekday)) return []
  return slots.filter((s) => !s.weekdays || s.weekdays.length === 0 || s.weekdays.includes(weekday))
}

// Soma dos valores dos horários de um dia da semana (uma ocorrência).
export function dayRevenue(weekdays: number[], slots: (RentalSlotDays & { price?: number })[], weekday: number): number {
  return slotsForWeekday(weekdays, slots, weekday).reduce((s, sl) => s + (Number(sl.price) || 0), 0)
}

// Limpa os dias de cada horário: só os que estão entre os dias do mensalista,
// e some com a lista quando cobre todos eles (fica igual ao formato antigo).
export function normalizeRentalSlots<T extends RentalSlotDays>(weekdays: number[], slots: T[]): T[] {
  const all = [...new Set(weekdays)]
  return slots.map((s) => {
    const { weekdays: own, ...rest } = s
    if (!own || own.length === 0) return rest as T
    const days = [...new Set(own)].filter((d) => all.includes(d)).sort((a, b) => a - b)
    if (days.length === 0 || days.length === all.length) return rest as T
    return { ...rest, weekdays: days } as T
  })
}

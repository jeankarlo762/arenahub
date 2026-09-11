import type { AvailabilitySlot } from '../types/court'

// Espelha backend/src/services/shift.service.ts (SHIFT_KEYS, MIN_SLOTS_FOR_SHIFT_PROMO).
export const SHIFT_KEYS = ['MANHA', 'TARDE', 'NOITE'] as const
export type ShiftKey = (typeof SHIFT_KEYS)[number]

export const SHIFT_LABELS: Record<ShiftKey, string> = {
  MANHA: 'Manhã',
  TARDE: 'Tarde',
  NOITE: 'Noite',
}

// A promoção do turno só prevalece quando 2+ horários dele são selecionados
// juntos — com 1 horário só, vale o preço normal (ver applyShiftPromo no backend).
export const MIN_SLOTS_FOR_SHIFT_PROMO = 2

// Agrupa os horários por turno (Manhã/Tarde/Noite, nessa ordem), com um grupo
// final "Outros" pros que não caem em nenhum turno ativo configurado.
export function groupSlotsByShift<T extends { shiftKey?: ShiftKey | null }>(
  slots: T[],
): { key: ShiftKey | 'OUTROS'; label: string; slots: T[] }[] {
  const groups: { key: ShiftKey | 'OUTROS'; label: string; slots: T[] }[] = [
    ...SHIFT_KEYS.map((key) => ({ key, label: SHIFT_LABELS[key], slots: [] as T[] })),
    { key: 'OUTROS' as const, label: 'Outros horários', slots: [] },
  ]
  for (const slot of slots) {
    const group = groups.find((g) => g.key === (slot.shiftKey ?? 'OUTROS')) ?? groups[groups.length - 1]
    group.slots.push(slot)
  }
  return groups.filter((g) => g.slots.length > 0)
}

// Preço efetivo de cada horário SELECIONADO, considerando a promoção do
// turno quando a seleção atual reúne 2+ horários dele — os demais horários
// (não selecionados, ou selecionados fora do mínimo) mantêm seu próprio preço.
export function effectivePriceOf(slot: AvailabilitySlot, selectedSlots: AvailabilitySlot[]): number {
  const basePrice = Number(slot.price ?? 0)
  if (!slot.shiftKey || slot.shiftPromoPrice == null) return basePrice
  const countInShift = selectedSlots.filter((s) => s.shiftKey === slot.shiftKey).length
  if (countInShift < MIN_SLOTS_FOR_SHIFT_PROMO) return basePrice
  return slot.shiftPromoPrice < basePrice ? slot.shiftPromoPrice : basePrice
}

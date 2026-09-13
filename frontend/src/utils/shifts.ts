import type { AvailabilitySlot } from '../types/court'

// Espelha backend/src/services/shift.service.ts (SHIFT_KEYS, SHIFT_PROMO_SLOT_COUNT).
export const SHIFT_KEYS = ['MANHA', 'TARDE', 'NOITE'] as const
export type ShiftKey = (typeof SHIFT_KEYS)[number]

export const SHIFT_LABELS: Record<ShiftKey, string> = {
  MANHA: 'Manhã',
  TARDE: 'Tarde',
  NOITE: 'Noite',
}

// A promoção do turno só prevalece quando a seleção reúne EXATAMENTE essa
// quantidade de horários dentro dele — com 1 horário, ou com 3+, vale o
// preço normal (ver applyShiftPromo no backend).
export const SHIFT_PROMO_SLOT_COUNT = 2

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
// turno quando a seleção atual reúne EXATAMENTE 2 horários dele — com 1 ou
// com 3+, mantém o preço normal. `shiftPromoPrice` é o valor TOTAL do combo
// (não o de um horário só) — divide por SHIFT_PROMO_SLOT_COUNT pra que a
// soma dos horários selecionados feche exatamente nesse valor (mesma conta
// de applyShiftPromo no backend, que efetivamente cobra o que é mostrado aqui).
export function effectivePriceOf(slot: AvailabilitySlot, selectedSlots: AvailabilitySlot[]): number {
  const basePrice = Number(slot.price ?? 0)
  if (!slot.shiftKey || slot.shiftPromoPrice == null) return basePrice
  const countInShift = selectedSlots.filter((s) => s.shiftKey === slot.shiftKey).length
  if (countInShift !== SHIFT_PROMO_SLOT_COUNT) return basePrice
  const perSlotPromoPrice = slot.shiftPromoPrice / SHIFT_PROMO_SLOT_COUNT
  return perSlotPromoPrice < basePrice ? perSlotPromoPrice : basePrice
}

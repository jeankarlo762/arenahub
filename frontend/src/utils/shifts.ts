import type { AvailabilitySlot } from '../types/court'

// Espelha backend/src/services/shift.service.ts (SHIFT_PROMO_SLOT_COUNT).
// As 3 chaves abaixo são só a SUGESTÃO padrão pra tenant novo — turnos são
// criados/editados/excluídos livremente, então não existe mais um enum fixo
// de chaves nem um mapa estático de rótulos (o nome vem do próprio turno).
export const DEFAULT_SHIFT_SUGGESTIONS = ['MANHA', 'TARDE', 'NOITE'] as const

// A promoção do turno só prevalece quando a seleção reúne EXATAMENTE essa
// quantidade de horários dentro dele — com 1 horário, ou com 3+, vale o
// preço normal (ver applyShiftPromo no backend).
export const SHIFT_PROMO_SLOT_COUNT = 2

// Agrupa os horários por turno, na ordem em que cada turno aparece pela
// primeira vez na grade, com um grupo final "Outros" pros que não caem em
// nenhum turno ativo configurado.
export function groupSlotsByShift<T extends { shiftKey?: string | null; shiftName?: string | null }>(
  slots: T[],
): { key: string; label: string; slots: T[] }[] {
  const groups: { key: string; label: string; slots: T[] }[] = []
  const others: T[] = []
  for (const slot of slots) {
    if (!slot.shiftKey) {
      others.push(slot)
      continue
    }
    let group = groups.find((g) => g.key === slot.shiftKey)
    if (!group) {
      group = { key: slot.shiftKey, label: slot.shiftName ?? slot.shiftKey, slots: [] }
      groups.push(group)
    }
    group.slots.push(slot)
  }
  if (others.length > 0) groups.push({ key: 'OUTROS', label: 'Outros horários', slots: others })
  return groups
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

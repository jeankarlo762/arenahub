// Deduplicação de leads vindos do Places: por placeId e, na falta de match, por telefone.

import { phoneKey } from './phone.service'
export { phoneKey }

// Mantém o primeiro de cada telefone; `knownPhones` (leads já salvos) é atualizado com os aceitos.
export function dedupeByPhone<T extends { telefone: string | null }>(items: T[], knownPhones: Set<string>): T[] {
  return items.filter((p) => {
    const key = phoneKey(p.telefone)
    if (!key) return true
    if (knownPhones.has(key)) return false
    knownPhones.add(key)
    return true
  })
}

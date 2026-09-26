// Deduplicação de leads vindos do Places: por placeId e, na falta de match, por telefone.

// Só dígitos, sem o +55; telefone curto demais (ou ausente) não serve de chave.
export function phoneKey(v: string | null | undefined): string | null {
  const d = (v ?? '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
  return d.length >= 8 ? d : null
}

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

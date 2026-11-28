// Busca tolerante: ignora maiúsculas/minúsculas e acentos ("agua" acha "ÁGUA S/ GÁS").
export function normalizeText(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

export function includesText(haystack: string, query: string): boolean {
  const q = normalizeText(query)
  return !q || normalizeText(haystack).includes(q)
}

const NO_CATEGORY = 'Sem categoria'

// Grade de produtos da comanda: filtro de categoria + busca pelo nome, juntos.
export function filterProducts<T extends { name: string; category?: string | null }>(products: T[], category: string, query: string): T[] {
  return products.filter((p) =>
    (category === 'Todos' || (p.category || NO_CATEGORY) === category) && includesText(p.name, query))
}

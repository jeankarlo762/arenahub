import { describe, it, expect } from 'vitest'
import { filterProducts, includesText, normalizeText } from './search'

const products = [
  { name: 'Brahma 1 Litro', category: 'Bebidas em geral' },
  { name: 'Brahma 600ml', category: 'Bebidas em geral' },
  { name: 'ÁGUA S/ GÁS', category: 'Bebidas em geral' },
  { name: 'Aluguel de bola', category: 'Quadra' },
  { name: 'Gelo', category: null },
]

describe('busca de produtos da comanda', () => {
  it('ignora maiúsculas e acentos', () => {
    expect(normalizeText('ÁGUA S/ GÁS')).toBe('agua s/ gas')
    expect(includesText('ÁGUA S/ GÁS', 'agua')).toBe(true)
    expect(includesText('Brahma 600ml', 'BRAHMA')).toBe(true)
  })
  it('busca vazia mostra tudo da categoria', () => {
    expect(filterProducts(products, 'Todos', '  ')).toHaveLength(5)
    expect(filterProducts(products, 'Sem categoria', '').map((p) => p.name)).toEqual(['Gelo'])
  })
  it('combina busca e categoria', () => {
    expect(filterProducts(products, 'Todos', 'brahma').map((p) => p.name)).toEqual(['Brahma 1 Litro', 'Brahma 600ml'])
    expect(filterProducts(products, 'Quadra', 'brahma')).toEqual([])
    expect(filterProducts(products, 'Bebidas em geral', 'agua').map((p) => p.name)).toEqual(['ÁGUA S/ GÁS'])
  })
})

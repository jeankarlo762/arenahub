import { describe, it, expect } from 'vitest'
import { extractFromResults, enrichWithSearch, type SearchResult } from './search-enrich.service'

// Formato de results[] do Tavily: title, url, content.
const mock: SearchResult[] = [
  { title: 'Pousada Baiuka - Booking.com', url: 'https://www.booking.com/hotel/br/baiuka.html', content: 'Pousada Baiuka em Bombinhas' },
  { title: 'Pousada Baiuka - Tripadvisor', url: 'https://www.tripadvisor.com.br/Hotel_Review-baiuka', content: 'Baiuka pousada' },
  { title: 'Baiuka Pousada (@pousadabaiuka) • Instagram', url: 'https://www.instagram.com/p/Cabc123/', content: 'Post da Baiuka Pousada' },
  { title: 'Baiuka Pousada (@pousadabaiuka) • Instagram', url: 'https://www.instagram.com/pousadabaiuka/', content: 'Baiuka Pousada em Bombinhas' },
  { title: 'Baiuka Pousada | Bombinhas SC', url: 'https://www.baiukapousada.com.br/quartos', content: 'Reserve na Baiuka Pousada' },
  { title: 'Baiuka Pousada links', url: 'https://linktr.ee/baiuka', content: 'Baiuka Pousada' },
]

describe('extractFromResults', () => {
  it('pega o primeiro Instagram válido e o primeiro domínio próprio, ignorando OTAs, agregadores e /p/', () => {
    expect(extractFromResults(mock, 'Baiuka Pousada')).toEqual({
      instagramHandle: 'pousadabaiuka',
      foundWebsite: 'https://www.baiukapousada.com.br',
      bioUrl: 'https://linktr.ee/baiuka',
    })
  })

  it('exige o nome do negócio no título ou conteúdo (homônimo)', () => {
    const r = extractFromResults([{ title: 'Hotel Sol Nascente', url: 'https://solnascente.com.br', content: 'Hotel em Recife' }], 'Baiuka Pousada')
    expect(r).toEqual({ instagramHandle: null, foundWebsite: null, bioUrl: null })
  })

  it('funciona atrás da interface SearchProvider', async () => {
    const r = await enrichWithSearch('Baiuka Pousada', 'Bombinhas', { search: async () => mock })
    expect(r?.instagramHandle).toBe('pousadabaiuka')
  })
})

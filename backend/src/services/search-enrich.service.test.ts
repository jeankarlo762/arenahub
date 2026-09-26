import { describe, it, expect } from 'vitest'
import { extractFromResults, enrichWithSearch, type SearchResult } from './search-enrich.service'

// Formato de results[] do Tavily: title, url, content.
const bombinhas = { city: 'Bombinhas', state: 'SC', address: 'Rua das Gaivotas, 10 - Bombas, Bombinhas - SC, 88215-000' }

const mock: SearchResult[] = [
  { title: 'Pousada Baiuka - Booking.com', url: 'https://www.booking.com/hotel/br/baiuka.html', content: 'Pousada Baiuka em Bombinhas' },
  { title: 'Pousada Baiuka - Tripadvisor', url: 'https://www.tripadvisor.com.br/Hotel_Review-baiuka', content: 'Baiuka pousada Bombinhas' },
  { title: 'Pousada Baiuka em Curitiba', url: 'https://instagram.com/baiuka_curitiba', content: 'Outra cidade, Curitiba - PR' },
  { title: 'Baiuka Pousada (@pousadabaiuka) • Instagram', url: 'https://www.instagram.com/p/Cabc123/', content: 'Post da Baiuka Pousada' },
  { title: 'Baiuka Pousada (@pousadabaiuka) • Instagram', url: 'https://www.instagram.com/pousadabaiuka/', content: 'Baiuka Pousada em Bombinhas' },
  { title: 'Baiuka Pousada | Bombinhas SC', url: 'https://www.baiukapousada.com.br/quartos', content: 'Reserve na Baiuka Pousada em Bombinhas' },
  { title: 'Baiuka Pousada links', url: 'https://linktr.ee/baiuka', content: 'Baiuka Pousada Bombinhas' },
]

describe('extractFromResults', () => {
  it('pega o Instagram e o domínio próprio confirmados pela cidade, ignorando OTAs, agregadores e /p/', () => {
    expect(extractFromResults(mock, 'Baiuka Pousada', bombinhas)).toEqual({
      instagramHandle: 'pousadabaiuka',
      foundWebsite: 'https://www.baiukapousada.com.br',
      bioUrl: 'https://linktr.ee/baiuka',
      instagramVerificar: false,
      foundWebsiteVerificar: false,
    })
  })

  it('homônimo em outra cidade ("Baiuka em Curitiba") vira sugestão "verificar", nunca confirmado', () => {
    const r = extractFromResults([mock[2]], 'Baiuka Pousada', bombinhas)
    expect(r.instagramHandle).toBe('baiuka_curitiba')
    expect(r.instagramVerificar).toBe(true)
  })

  it('exige o nome do negócio no título ou conteúdo', () => {
    const r = extractFromResults([{ title: 'Hotel Sol Nascente', url: 'https://solnascente.com.br', content: 'Hotel em Bombinhas' }], 'Baiuka Pousada', bombinhas)
    expect(r).toMatchObject({ instagramHandle: null, foundWebsite: null, bioUrl: null })
  })

  it('normaliza acento e caixa na cidade', () => {
    const r = extractFromResults(
      [{ title: 'Pousada Sol', url: 'https://pousadasol.com.br', content: 'Pousada Sol em FLORIANÓPOLIS' }],
      'Pousada Sol',
      { city: 'Florianópolis', state: 'SC' },
    )
    expect(r.foundWebsite).toBe('https://pousadasol.com.br')
    expect(r.foundWebsiteVerificar).toBe(false)
  })

  it('funciona atrás da interface SearchProvider', async () => {
    const r = await enrichWithSearch('Baiuka Pousada', bombinhas, { search: async () => mock })
    expect(r?.instagramHandle).toBe('pousadabaiuka')
  })
})

describe('homônimo dentro do mesmo estado (Pousada Genoveva)', () => {
  const results: SearchResult[] = [
    { title: 'Pousada Genoveva (@genoveva_floripa) • Instagram', url: 'https://www.instagram.com/genoveva_floripa/', content: 'Pousada Genoveva em Florianópolis, SC' },
    { title: 'Pousada Genoveva | Florianópolis SC', url: 'https://www.genovevafloripa.com.br', content: 'Pousada Genoveva Florianópolis - SC' },
    { title: 'Pousada Genoveva (@pousadagenoveva_laguna) • Instagram', url: 'https://www.instagram.com/pousadagenoveva_laguna/', content: 'Pousada Genoveva, Laguna - Santa Catarina' },
    { title: 'Pousada Genoveva Laguna', url: 'https://www.pousadagenoveva.com.br', content: 'Pousada Genoveva em Laguna' },
  ]

  it('lead em Laguna fica com o perfil e o site de Laguna, confirmados', () => {
    const r = extractFromResults(results, 'Pousada Genoveva', { city: 'Laguna', state: 'SC' })
    expect(r).toMatchObject({
      instagramHandle: 'pousadagenoveva_laguna', instagramVerificar: false,
      foundWebsite: 'https://www.pousadagenoveva.com.br', foundWebsiteVerificar: false,
    })
  })

  it('se só existir o de Florianópolis, o lead de Laguna recebe só sugestão "verificar"', () => {
    const r = extractFromResults(results.slice(0, 2), 'Pousada Genoveva', { city: 'Laguna', state: 'SC' })
    expect(r.instagramHandle).toBe('genoveva_floripa')
    expect(r.instagramVerificar).toBe(true)
    expect(r.foundWebsite).toBe('https://www.genovevafloripa.com.br')
    expect(r.foundWebsiteVerificar).toBe(true)
  })

  it('dois perfis com a cidade no snippet = empate -> verificar', () => {
    const r = extractFromResults(
      [
        { title: 'Pousada Genoveva', url: 'https://instagram.com/genoveva_a', content: 'Pousada Genoveva Laguna' },
        { title: 'Pousada Genoveva', url: 'https://instagram.com/genoveva_b', content: 'Pousada Genoveva Laguna' },
      ],
      'Pousada Genoveva',
      { city: 'Laguna', state: 'SC' },
    )
    expect(r.instagramHandle).toBe('genoveva_a')
    expect(r.instagramVerificar).toBe(true)
  })
})

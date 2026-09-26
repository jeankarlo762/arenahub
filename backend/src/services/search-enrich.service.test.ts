import { describe, it, expect } from 'vitest'
import { extractFromResults, extractSiteByHandle, enrichWithSearch, type SearchResult } from './search-enrich.service'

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

describe('cidade via addressComponents do Places', () => {
  const components = [
    { longText: '100', shortText: '100', types: ['street_number'] },
    { longText: 'Rua das Flores', shortText: 'R. das Flores', types: ['route'] },
    { longText: 'Mar Grosso', shortText: 'Mar Grosso', types: ['sublocality_level_1', 'sublocality', 'political'] },
    { longText: 'Laguna', shortText: 'Laguna', types: ['administrative_area_level_2', 'political'] },
    { longText: 'Santa Catarina', shortText: 'SC', types: ['administrative_area_level_1', 'political'] },
  ]
  const result: SearchResult[] = [{ title: 'Pousada Sol', url: 'https://pousadasol.com.br', content: 'Pousada Sol no bairro Mar Grosso' }]

  it('bairro (componente) confirma mesmo sem a cidade exibida no card', () => {
    const r = extractFromResults(result, 'Pousada Sol', { city: 'Tubarão', state: 'SC', addressComponents: components })
    expect(r.foundWebsiteVerificar).toBe(false)
  })

  it('formattedAddress também conta', () => {
    const r = extractFromResults(result, 'Pousada Sol', { city: 'Tubarão', state: 'SC', address: 'R. das Flores, 100 - Mar Grosso, Laguna - SC, 88790-000' })
    expect(r.foundWebsiteVerificar).toBe(false)
  })

  it('rua e estado não confirmam', () => {
    const r = extractFromResults(
      [{ title: 'Pousada Sol', url: 'https://pousadasol.com.br', content: 'Pousada Sol, Rua das Flores, SC' }],
      'Pousada Sol',
      { city: 'Tubarão', state: 'SC', addressComponents: components.filter((c) => !c.types.includes('sublocality')) },
    )
    expect(r.foundWebsiteVerificar).toBe(true)
  })
})

describe('segunda busca pelo @ do Instagram', () => {
  const loc = { city: 'Tubarão', state: 'SC' }
  const handleHit: SearchResult[] = [
    { title: 'Arena GTR Beach Sports | Tubarão', url: 'https://www.arenagtr.com.br/agenda', content: 'Aulas e locação em Tubarão. Siga @arena.gtr' },
  ]

  it('sem site na 1ª busca, usa o @ conhecido e aceita o domínio quando o nome/@ aparece + cidade', async () => {
    const queries: string[] = []
    const provider = {
      async search(q: string) {
        queries.push(q)
        return q.startsWith('"arena.gtr"') ? handleHit : [{ title: 'Arena GTR Beach Sports', url: 'https://instagram.com/arena.gtr', content: 'Tubarão' }]
      },
    }
    const r = await enrichWithSearch('Arena GTR Beach Sports', loc, provider, 'arena.gtr')
    expect(queries).toEqual(['"Arena GTR Beach Sports" Tubarão', '"arena.gtr"', '"Arena GTR Beach Sports" site oficial'])
    expect(r).toMatchObject({ foundWebsite: 'https://www.arenagtr.com.br', foundWebsiteVerificar: false })
  })

  it('domínio que só cita o @ (sem o nome) é aceito; sem cidade vira "verificar"', () => {
    const r = extractSiteByHandle([{ title: 'Quadras de areia', url: 'https://gtrsports.com.br', content: 'Instagram: @arena.gtr' }], 'Arena GTR Beach Sports', 'arena.gtr', loc)
    expect(r).toEqual({ foundWebsite: 'https://gtrsports.com.br', verificar: true })
  })

  it('domínio sem nome nem @ é rejeitado', () => {
    expect(extractSiteByHandle([{ title: 'Outra coisa', url: 'https://outra.com.br', content: 'Tubarão' }], 'Arena GTR Beach Sports', 'arena.gtr', loc)).toBeNull()
  })

  it('não faz segunda busca sem @ nem quando a 1ª já achou o site', async () => {
    let calls = 0
    const provider = { async search() { calls += 1; return handleHit } }
    await enrichWithSearch('Arena GTR Beach Sports', loc, provider)
    expect(calls).toBe(1)
    await enrichWithSearch('Arena GTR Beach Sports', loc, provider, 'arena.gtr')
    expect(calls).toBe(2) // 1ª busca já trouxe o site
  })
})

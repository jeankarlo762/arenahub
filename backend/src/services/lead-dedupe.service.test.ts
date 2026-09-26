import { describe, it, expect, vi, beforeEach } from 'vitest'
import { dedupeByPhone, phoneKey } from './lead-dedupe.service'

const lead = (id: string, telefone: string | null) => ({ id, telefone })

describe('dedupe por telefone', () => {
  it('formatos diferentes do mesmo telefone são duplicados', () => {
    expect(phoneKey('+55 48 99103-1021')).toBe(phoneKey('(48) 99103-1021'))
    expect(phoneKey('(48) 99103-1021')).toBe(phoneKey('48991031021'))
    const r = dedupeByPhone([lead('a', '+55 48 99103-1021'), lead('b', '(48) 99103-1021'), lead('c', '48991031021')], new Set())
    expect(r.map((l) => l.id)).toEqual(['a'])
  })

  it('telefones diferentes não são deduplicados', () => {
    const r = dedupeByPhone([lead('a', '(48) 99103-1021'), lead('b', '(48) 99103-1022')], new Set())
    expect(r.map((l) => l.id)).toEqual(['a', 'b'])
  })

  it('sem telefone: não é removido e não deduplica outros sem telefone', () => {
    const r = dedupeByPhone([lead('a', null), lead('b', null), lead('c', ''), lead('d', '(48) 99103-1021')], new Set())
    expect(r.map((l) => l.id)).toEqual(['a', 'b', 'c', 'd'])
  })

  it('fixo e celular com o mesmo DDD e números diferentes continuam separados', () => {
    const r = dedupeByPhone([lead('fixo', '(48) 3645-1021'), lead('cel', '(48) 99103-1021')], new Set())
    expect(r.map((l) => l.id)).toEqual(['fixo', 'cel'])
  })

  it('telefone já salvo (outra aba) é removido', () => {
    const known = new Set([phoneKey('(48) 99103-1021') as string])
    expect(dedupeByPhone([lead('a', '+55 48 99103-1021')], known)).toEqual([])
  })
})

// Integração com buscarLeads: prisma e Places mockados.
const mocks = vi.hoisted(() => ({
  prisma: {
    nicho: { findUnique: vi.fn() },
    buscaLog: { create: vi.fn() },
    prospect: { findMany: vi.fn(), createMany: vi.fn() },
  },
  searchPlaces: vi.fn(),
}))
vi.mock('../config/database', () => ({ prisma: mocks.prisma }))
vi.mock('./places.service', async (orig) => ({ ...(await orig<typeof import('./places.service')>()), searchPlaces: mocks.searchPlaces }))
vi.mock('./site-classify-queue.service', () => ({ enqueueManySiteClassify: vi.fn(), enqueueSiteClassify: vi.fn() }))

describe('buscarLeads: duplicado contra lead de outra aba conta em "já existiam"', () => {
  beforeEach(() => vi.clearAllMocks())

  it('remove pelo telefone e reflete em duplicados', async () => {
    const { buscarLeads } = await import('./lead.service')
    const place = (placeId: string, telefone: string | null) => ({
      placeId, nome: placeId, endereco: null, addressComponents: null, telefone, website: null, avaliacao: 4, numAvaliacoes: 10,
    })
    mocks.prisma.nicho.findUnique.mockResolvedValue({ id: 'n1', nome: 'Pousada' })
    mocks.searchPlaces.mockResolvedValue([
      place('p1', '(48) 99103-1021'), // já salvo em outra aba
      place('p2', '(48) 98888-0000'),
      place('p3', '48988880000'), // repete o p2 dentro da própria busca
    ])
    mocks.prisma.prospect.findMany.mockImplementation(async (args: { where?: { placeId?: unknown; whatsapp?: unknown } }) => {
      if (args.where?.placeId) return []
      if (args.where?.whatsapp) return [{ whatsapp: '+55 48 99103-1021' }]
      return []
    })
    mocks.prisma.prospect.createMany.mockImplementation(async ({ data }: { data: unknown[] }) => ({ count: data.length }))

    const r = await buscarLeads('n1', 'Laguna - SC')
    expect(r).toMatchObject({ encontrados: 3, novos: 1, duplicados: 2 })
    expect(mocks.prisma.prospect.createMany.mock.calls[0][0].data.map((d: { placeId: string }) => d.placeId)).toEqual(['p2'])
  })
})

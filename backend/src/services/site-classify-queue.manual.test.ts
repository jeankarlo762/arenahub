import { describe, it, expect, vi } from 'vitest'

const lead = {
  id: 'l1', arenaName: 'Arena GTR', city: 'Tubarão', state: 'SC', address: null, addressComponents: null, whatsapp: null, phoneE164: 'x',
  website: 'https://instagram.com/arena.gtr', statusSite: 'so_instagram', verificadoEm: null, enrichedAt: null,
  instagramHandle: 'meu.manual', instagramManual: true, instagramVerificar: false,
  foundWebsite: 'https://meusite.com.br', siteManual: true, foundWebsiteVerificar: false, foundSiteStatus: 'ok', foundWebsiteSource: 'manual',
}
const updates: Record<string, unknown>[] = []
let done: () => void
const finished = new Promise<void>((r) => { done = r })

vi.mock('../config/database', () => ({
  prisma: {
    prospect: {
      findUnique: async () => ({ ...lead }),
      update: async ({ data }: { data: Record<string, unknown> }) => {
        updates.push(data)
        Object.assign(lead, data)
        if ('leadScore' in data) done()
        return { ...lead }
      },
    },
  },
}))
vi.mock('./site-classifier.service', () => ({
  classifyPresencaDigital: async () => ({
    status: 'so_instagram', siteUrl: null, linksEncontrados: {}, fonte: 'maps', siteStatus: null,
    instagramHandle: 'do.google', foundWebsite: 'https://achado-no-google.com.br', foundSiteStatus: 'ok', foundSource: 'link_na_bio',
  }),
  findOwnSiteInBio: async () => null,
}))
vi.mock('./search-enrich.service', () => ({
  isSearchConfigured: () => true,
  SearchQuotaError: class extends Error {},
  enrichWithSearch: async () => ({ instagramHandle: 'da.busca', foundWebsite: 'https://da-busca.com.br', bioUrl: null, instagramVerificar: false, foundWebsiteVerificar: false }),
}))
vi.mock('./site-health.service', () => ({ checkSiteHealth: async () => ({ status: 'fora_do_ar' }) }))

describe('campos manuais na fila de classificação', () => {
  it('site e @ manuais não são sobrescritos pela classificação nem pelo enriquecimento', async () => {
    const { enqueueSiteClassify } = await import('./site-classify-queue.service')
    enqueueSiteClassify('l1', true)
    await finished
    for (const d of updates) {
      expect(d.instagramHandle ?? 'meu.manual').toBe('meu.manual')
      expect(d.foundWebsite ?? 'https://meusite.com.br').toBe('https://meusite.com.br')
      expect(d.foundSiteStatus ?? 'ok').toBe('ok')
    }
    expect(lead.instagramHandle).toBe('meu.manual')
    expect(lead.foundWebsite).toBe('https://meusite.com.br')
  })
})

import { describe, it, expect } from 'vitest'
import { computeLeadScore, type ScoreInput } from './lead-score.service'

const base: ScoreInput = {
  avaliacao: 4.5, numAvaliacoes: 100, statusSite: 'sem_site', siteStatus: null, whatsapp: '48999999999',
  instagram: null, instagramHandle: null, foundWebsite: null, foundSiteStatus: null,
}

describe('computeLeadScore', () => {
  it('sem site pontua mais que site próprio ok', () => {
    expect(computeLeadScore(base)).toBeGreaterThan(computeLeadScore({ ...base, statusSite: 'site_proprio', siteStatus: 'ok' }))
  })
  it('Instagram sem site dá bônus extra', () => {
    expect(computeLeadScore({ ...base, instagramHandle: 'x' })).toBeGreaterThan(computeLeadScore(base))
  })
  it('site achado na busca e funcionando também penaliza', () => {
    expect(computeLeadScore({ ...base, foundWebsite: 'https://x.com', foundSiteStatus: 'ok' })).toBeLessThan(computeLeadScore(base))
  })
  it('sem telefone vai para o fim', () => {
    expect(computeLeadScore({ ...base, whatsapp: null })).toBeLessThan(computeLeadScore({ ...base, statusSite: 'site_proprio', siteStatus: 'ok' }))
  })
})

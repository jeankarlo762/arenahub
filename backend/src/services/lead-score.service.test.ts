import { describe, it, expect } from 'vitest'
import { computeLeadScore, SCORE_WEIGHTS, type ScoreInput } from './lead-score.service'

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

describe('computeLeadScore: prioridade de negócio tocado pelo dono', () => {
  const b = { ...base, numAvaliacoes: 10, phoneMobile: null }
  it('celular pontua mais que fixo', () => {
    expect(computeLeadScore({ ...b, phoneMobile: true })).toBeGreaterThan(computeLeadScore({ ...b, phoneMobile: false }))
    expect(computeLeadScore({ ...b, phoneMobile: true }) - computeLeadScore(b)).toBe(SCORE_WEIGHTS.bonusCelular)
    expect(computeLeadScore(b) - computeLeadScore({ ...b, phoneMobile: false })).toBe(SCORE_WEIGHTS.penalidadeFixo)
  })
  it('faixa 50-400 avaliações ganha bônus; acima de 800 leva penalidade', () => {
    const at = (n: number) => computeLeadScore({ ...b, numAvaliacoes: n, avaliacao: 0 })
    expect(at(50) - at(49)).toBe(SCORE_WEIGHTS.bonusAvaliacoesIdeais)
    expect(at(400) - at(401)).toBe(SCORE_WEIGHTS.bonusAvaliacoesIdeais)
    expect(at(800) - at(801)).toBe(SCORE_WEIGHTS.penalidadeAvaliacoesAltas)
    expect(at(400) - at(800)).toBe(SCORE_WEIGHTS.bonusAvaliacoesIdeais)
  })
  it('2+ negócios do mesmo dono ganham bônus; 1 não', () => {
    expect(computeLeadScore({ ...b, ownerGroupSize: 2 }) - computeLeadScore({ ...b, ownerGroupSize: 1 })).toBe(SCORE_WEIGHTS.bonusMesmoDono)
    expect(computeLeadScore({ ...b, ownerGroupSize: 3 })).toBe(computeLeadScore({ ...b, ownerGroupSize: 2 }))
  })
})

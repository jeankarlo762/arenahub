// Score de prioridade do lead (maior = mais quente). Pesos ajustáveis aqui.
export const SCORE_WEIGHTS = {
  bonusSemSiteProprio: 4, // sem site, só Instagram/Facebook, link na bio, só OTA ou site fora do ar
  bonusInstagramSemSite: 3, // tem Instagram mas não tem site próprio funcionando
  penalidadeSiteOk: 6, // site próprio funcionando
  penalidadeSemTelefone: 1000, // sem telefone não serve pra campanha de WhatsApp: vai pro fim
}

export interface ScoreInput {
  avaliacao: number | null
  numAvaliacoes: number | null
  statusSite: string
  siteStatus: string | null
  whatsapp: string | null
  instagram: string | null
  instagramHandle: string | null
  foundWebsite: string | null
  foundSiteStatus: string | null
  instagramVerificar?: boolean // sugestão não confirmada não conta no score
  foundWebsiteVerificar?: boolean
}

// Tem site próprio funcionando: o do Google (statusSite=site_proprio) ou um achado na busca com saúde ok.
function hasWorkingOwnSite(l: ScoreInput): boolean {
  if (l.statusSite === 'site_proprio' && (l.siteStatus == null || l.siteStatus === 'ok')) return true
  return !!l.foundWebsite && !l.foundWebsiteVerificar && l.foundSiteStatus === 'ok'
}

export function computeLeadScore(l: ScoreInput): number {
  const W = SCORE_WEIGHTS
  let score = Math.log((l.numAvaliacoes ?? 0) + 1) * (l.avaliacao ?? 0)
  if (hasWorkingOwnSite(l)) {
    score -= W.penalidadeSiteOk
  } else {
    score += W.bonusSemSiteProprio
    if ((l.instagramHandle && !l.instagramVerificar) || l.instagram) score += W.bonusInstagramSemSite
  }
  if (!l.whatsapp || l.whatsapp.replace(/\D/g, '').length < 8) score -= W.penalidadeSemTelefone
  return Math.round(score * 100) / 100
}

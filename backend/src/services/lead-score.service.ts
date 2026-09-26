// Score de prioridade do lead (maior = mais quente). Pesos ajustáveis aqui.
export const SCORE_WEIGHTS = {
  bonusSemSiteProprio: 4, // sem site, só Instagram/Facebook, link na bio, só OTA ou site fora do ar
  bonusInstagramSemSite: 3, // tem Instagram mas não tem site próprio funcionando
  penalidadeSiteOk: 6, // site próprio funcionando
  bonusCelular: 3, // celular = provável dono no WhatsApp
  penalidadeFixo: 4, // fixo: dono raramente atende WhatsApp nesse número
  bonusAvaliacoesIdeais: 3, // faixa de 50 a 400 avaliações: negócio ativo, mas ainda tocado pelo dono
  penalidadeAvaliacoesAltas: 3, // acima de 800: hotel grande, decisão mais lenta
  bonusMesmoDono: 3, // 2+ negócios com o mesmo telefone
  penalidadeSemTelefoneComInstagram: 5, // sem telefone mas com Instagram confirmado: ainda dá pra abordar por lá
  penalidadeSemTelefone: 1000, // sem telefone não serve pra campanha de WhatsApp: vai pro fim
}

export const AVALIACOES_IDEAL = { min: 50, max: 400 }
export const AVALIACOES_ALTAS = 800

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
  phoneMobile?: boolean | null // true celular, false fixo, null/undefined desconhecido
  ownerGroupSize?: number // negócios com o mesmo telefone (1 = sozinho)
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
  const n = l.numAvaliacoes ?? 0
  if (n >= AVALIACOES_IDEAL.min && n <= AVALIACOES_IDEAL.max) score += W.bonusAvaliacoesIdeais
  else if (n > AVALIACOES_ALTAS) score -= W.penalidadeAvaliacoesAltas
  if (l.phoneMobile === true) score += W.bonusCelular
  else if (l.phoneMobile === false) score -= W.penalidadeFixo
  if ((l.ownerGroupSize ?? 1) >= 2) score += W.bonusMesmoDono
  if (!l.whatsapp || l.whatsapp.replace(/\D/g, '').length < 8) {
    // Penalidade máxima só sem telefone E sem Instagram confirmado.
    const instagramConfirmado = (!!l.instagramHandle && !l.instagramVerificar) || !!l.instagram
    score -= instagramConfirmado ? W.penalidadeSemTelefoneComInstagram : W.penalidadeSemTelefone
  }
  return Math.round(score * 100) / 100
}

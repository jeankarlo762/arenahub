// Fila in-process (sem Redis/BullMQ) pra rodar classifyPresencaDigital em
// background, com concorrência limitada, sem travar a resposta de
// /leads/buscar ou /leads/import. Cache: não reprocessa lead com
// verificadoEm < CACHE_DIAS, exceto quando reverificar=true (força).
import { prisma } from '../config/database'
import { classifyPresencaDigital, findOwnSiteInBio } from './site-classifier.service'
import type { AddressComponent } from './places.service'
import { enrichWithSearch, isSearchConfigured, SearchQuotaError } from './search-enrich.service'
import { classifyDomain, domainRelatesToBusiness } from './domain-classifier.service'
import { rejectFoundSite, rejectInstagramHandle } from './found-site-rules.service'
import { checkSiteHealth } from './site-health.service'
import { BusinessDiscoveryError, getBusinessDiscovery, isBusinessDiscoveryConfigured } from './instagram-business-discovery.service'
import { parsePhone } from './phone.service'
import { computeLeadScore } from './lead-score.service'
import { syncOwnerGroups, ownerGroupSize } from './owner-group.service'

const CONCURRENCY = 3
const CACHE_DIAS = 30

interface QueueItem {
  id: string
  force: boolean
}

const queue: QueueItem[] = []
const queued = new Set<string>()
let running = 0
let quotaHit = false // cota da busca esgotada: pula a busca até a fila esvaziar
let discoveryBlocked = false // rate limit/token da Graph API: pula a Business Discovery até a fila esvaziar

function hostOf(url: string): string | null {
  try { return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, '').toLowerCase() } catch { return null }
}

function isCacheValido(verificadoEm: Date | null): boolean {
  if (!verificadoEm) return false
  const idadeDias = (Date.now() - verificadoEm.getTime()) / (24 * 60 * 60 * 1000)
  return idadeDias < CACHE_DIAS
}

// Sem site próprio funcionando no Google -> vale procurar Instagram/site na web.
function needsEnrichment(statusSite: string): boolean {
  return statusSite !== 'site_proprio'
}

async function processOne(item: QueueItem) {
  let lead = await prisma.prospect.findUnique({ where: { id: item.id } })
  if (!lead) return

  // Backfill do telefone em E.164 pra leads antigos/importados.
  if (!lead.phoneE164 && lead.whatsapp) {
    const parsed = parsePhone([lead.whatsapp])
    if (parsed) {
      lead = await prisma.prospect.update({ where: { id: item.id }, data: { phoneE164: parsed.e164, phoneCountry: parsed.country, phoneMobile: parsed.isMobile } })
      await syncOwnerGroups([parsed.e164])
      lead = (await prisma.prospect.findUnique({ where: { id: item.id } })) ?? lead
    }
  }

  if (item.force || !isCacheValido(lead.verificadoEm)) {
    const r = await classifyPresencaDigital(lead.website, lead.arenaName, lead.whatsapp)
    lead = await prisma.prospect.update({
      where: { id: item.id },
      data: {
        statusSite: r.status,
        siteUrl: r.siteUrl,
        linksEncontrados: r.linksEncontrados as object,
        fonte: r.fonte,
        siteStatus: r.siteStatus,
        siteCheckReason: r.siteCheckReason ?? null,
        instagram: r.linksEncontrados.instagram ?? lead.instagram,
        ...(r.instagramHandle && !lead.instagramManual ? { instagramHandle: r.instagramHandle, instagramVerificar: false } : {}),
        ...(r.foundWebsite && !lead.siteManual && !rejectFoundSite(r.foundWebsite, { arenaName: lead.arenaName, city: lead.city, state: lead.state, website: lead.website, instagramHandle: r.instagramHandle ?? lead.instagramHandle }, { allowUnrelated: true })
          ? { foundWebsiteVerificar: !domainRelatesToBusiness(new URL(r.foundWebsite).hostname, lead.arenaName, r.instagramHandle ?? lead.instagramHandle), foundWebsite: r.foundWebsite, foundSiteStatus: r.foundSiteStatus, foundSiteCheckReason: r.foundSiteCheckReason ?? null, foundWebsiteSource: r.foundSource } : {}),
        verificadoEm: new Date(),
      },
    })
  }

  // Enriquecimento via busca web (Tavily): só sem site próprio, sem reenriquecer em < 30 dias.
  // Cota esgotada para a leva: os demais leads seguem só com classificação e score.
  if (isSearchConfigured() && !quotaHit && needsEnrichment(lead.statusSite) && (item.force || !isCacheValido(lead.enrichedAt) || lead.enrichError)) {
    try {
      const found = await enrichWithSearch(lead.arenaName, { city: lead.city, state: lead.state, address: lead.address, addressComponents: lead.addressComponents as AddressComponent[] | null }, undefined, lead.instagramHandle)
      if (found) {
        if (lead.siteManual) found.foundWebsite = null // campos manuais nunca são sobrescritos
        if (lead.instagramManual) found.instagramHandle = null
        if (found.instagramHandle && rejectInstagramHandle(found.instagramHandle, { arenaName: lead.arenaName, city: lead.city, state: lead.state })) found.instagramHandle = null
        let foundWebsite = found.foundWebsite ?? lead.foundWebsite
        let foundVerificar = found.foundWebsite ? found.foundWebsiteVerificar : lead.foundWebsiteVerificar
        let source: string | null = found.foundWebsite ? 'busca' : lead.foundWebsiteSource
        // Link na bio citado na busca: extrai o site próprio direto, sem gastar crédito.
        if (!lead.siteManual && !found.foundWebsite && !foundWebsite && found.bioUrl) {
          const bio = await findOwnSiteInBio(found.bioUrl, lead.arenaName, lead.whatsapp).catch(() => null)
          if (bio?.site) { foundWebsite = bio.site.url; source = 'link_na_bio'; foundVerificar = !domainRelatesToBusiness(new URL(bio.site.url).hostname, lead.arenaName, found.instagramHandle ?? lead.instagramHandle) }
        }
        // Rede social, diretório, governo, mesmo site do Google, outro estado ou sem relação nunca é site próprio
        // (nem passa pelo health check). Vindo da bio, "sem relação" só rebaixa para "verificar".
        const ctx = { arenaName: lead.arenaName, city: lead.city, state: lead.state, website: lead.website, instagramHandle: found.instagramHandle ?? lead.instagramHandle }
        if (foundWebsite && !lead.siteManual && rejectFoundSite(foundWebsite, ctx, { allowUnrelated: source === 'link_na_bio' })) { foundWebsite = null; foundVerificar = false; source = null }
        const check = foundWebsite && !lead.siteManual ? await checkSiteHealth(foundWebsite) : null
        const health = foundWebsite ? (check ? check.status : lead.foundSiteStatus) : null
        lead = await prisma.prospect.update({
          where: { id: item.id },
          data: {
            instagramHandle: found.instagramHandle ?? lead.instagramHandle,
            instagramVerificar: found.instagramHandle ? found.instagramVerificar : lead.instagramVerificar,
            foundWebsite,
            foundWebsiteVerificar: foundWebsite ? foundVerificar : false,
            foundSiteStatus: health,
            foundSiteCheckReason: foundWebsite ? (check ? check.reason : lead.foundSiteCheckReason) : null,
            foundWebsiteSource: foundWebsite ? source : null,
            enrichedAt: new Date(),
            enrichError: null,
          },
        })
      }
    } catch (err) {
      if (err instanceof SearchQuotaError) {
        quotaHit = true
        console.error('[site-classify-queue] cota da busca esgotada — enriquecimento pausado nesta leva:', err.message)
      } else {
        console.error(`[site-classify-queue] falha ao enriquecer lead ${item.id}:`, err)
        // Falha técnica (timeout/rede): registra no lead e NÃO toca enrichedAt, pra retentar na próxima leva.
        const msg = err instanceof Error ? err.message : String(err)
        await prisma.prospect.update({ where: { id: item.id }, data: { enrichError: msg.slice(0, 300) } }).catch((e) => console.error('[site-classify-queue] não gravou enrichError:', e))
      }
    }
  }

  // Business Discovery (Instagram Graph API): só com @ confirmado, sem reconsultar em < 30 dias.
  // Site vindo dela passa pela mesma régua dos demais (rejectFoundSite, domainRelatesToBusiness, checkSiteHealth).
  if (isBusinessDiscoveryConfigured() && !discoveryBlocked && lead.instagramHandle && !lead.instagramVerificar && (item.force || !isCacheValido(lead.businessDiscoveryCheckedAt))) {
    try {
      const bd = await getBusinessDiscovery(lead.instagramHandle)
      console.log(`[site-classify-queue] Business Discovery @${lead.instagramHandle} (${lead.arenaName}): ${bd ? `${bd.followersCount ?? '?'} seg., site ${bd.website ?? 'nenhum'}` : 'conta não encontrada'}`)
      const data: Record<string, unknown> = { businessDiscoveryCheckedAt: new Date() }
      if (bd) {
        data.instagramFollowers = bd.followersCount
        data.instagramMediaCount = bd.mediaCount
        const ctx = { arenaName: lead.arenaName, city: lead.city, state: lead.state, website: lead.website, instagramHandle: lead.instagramHandle }
        // Link na bio (linktr.ee etc.): extrai o site próprio de dentro da página, como no resto do código.
        let bdSite = bd.website
        if (bdSite && !lead.siteManual && classifyDomain(hostOf(bdSite) ?? '') === 'link_na_bio') {
          bdSite = (await findOwnSiteInBio(bdSite, lead.arenaName, lead.whatsapp).catch(() => null))?.site?.url ?? null
        }
        const bdHost = bdSite ? hostOf(bdSite) : null
        // Só preenche quando não há site achado (ou o atual está por confirmar); nunca sobrescreve site manual.
        const canFill = !lead.siteManual && (!lead.foundWebsite || lead.foundWebsiteVerificar)
        if (bdSite && bdHost && canFill && hostOf(lead.foundWebsite ?? '') !== bdHost && !rejectFoundSite(bdSite, ctx, { allowUnrelated: true })) {
          const check = await checkSiteHealth(bdSite)
          data.foundWebsite = bdSite
          data.foundWebsiteVerificar = !domainRelatesToBusiness(bdHost, lead.arenaName, lead.instagramHandle)
          data.foundSiteStatus = check.status
          data.foundSiteCheckReason = check.reason
          data.foundWebsiteSource = 'instagram'
        }
      }
      lead = await prisma.prospect.update({ where: { id: item.id }, data })
    } catch (err) {
      if (err instanceof BusinessDiscoveryError) {
        // rate limit/token/config valem para a leva toda; falha de rede só deste lead (sem marcar checkedAt, retenta depois).
        if (err.kind !== 'network' && err.kind !== 'unknown') discoveryBlocked = true
        console.error(`[site-classify-queue] Business Discovery (${err.kind})${discoveryBlocked ? ' — pausada nesta leva' : ''}:`, err.message)
      } else {
        console.error(`[site-classify-queue] falha na Business Discovery do lead ${item.id}:`, err)
      }
    }
  }

  await prisma.prospect.update({ where: { id: item.id }, data: { leadScore: computeLeadScore({ ...lead, ownerGroupSize: await ownerGroupSize(lead) }) } })
}

function pump() {
  while (running < CONCURRENCY && queue.length > 0) {
    const item = queue.shift() as QueueItem
    queued.delete(item.id)
    running += 1
    processOne(item)
      .catch((err) => console.error(`[site-classify-queue] falha ao classificar lead ${item.id}:`, err))
      .finally(() => {
        running -= 1
        if (running === 0 && queue.length === 0) { quotaHit = false; discoveryBlocked = false }
        pump()
      })
  }
}

// Enfileira um lead pra (re)classificação. `force=true` ignora o cache de 30
// dias (usado pelo botão "reverificar" da UI).
export function enqueueSiteClassify(leadId: string, force = false): void {
  if (queued.has(leadId)) return
  queued.add(leadId)
  queue.push({ id: leadId, force })
  pump()
}

export function enqueueManySiteClassify(leadIds: string[]): void {
  for (const id of leadIds) enqueueSiteClassify(id, false)
}

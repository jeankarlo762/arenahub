// Reprocessa leads: limpa foundWebsite que cai na lista de bloqueio, é rede social ou não tem
// relação com o nome/@; reclassifica statusSite (websiteUri em lista de bloqueio) e recalcula o score.
// Uso: tsx prisma/reprocess-found-websites.ts [--apply]   (sem --apply é simulação)
import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { domainRelatesToBusiness, isBlockedDomain, isSocialHost } from '../src/services/domain-classifier.service'
import { classifySite } from '../src/services/site-kind.service'
import { computeLeadScore } from '../src/services/lead-score.service'

const prisma = new PrismaClient()
const apply = process.argv.includes('--apply')

function host(url: string): string | null {
  try { return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname } catch { return null }
}

async function main() {
  const leads = await prisma.prospect.findMany()
  const rows: Record<string, string | number>[] = []
  for (const l of leads) {
    let data: Record<string, unknown> = {}
    let motivo = ''
    if (l.foundWebsite && !l.siteManual) {
      const h = host(l.foundWebsite)
      if (!h || isSocialHost(h)) motivo = 'rede social'
      else if (isBlockedDomain(h)) motivo = 'lista de bloqueio'
      else if (!domainRelatesToBusiness(h, l.arenaName, l.instagramHandle)) motivo = 'sem relação com nome/@'
      if (motivo) data = { foundWebsite: null, foundWebsiteVerificar: false, foundSiteStatus: null, foundSiteCheckReason: null, foundWebsiteSource: null }
    }
    // websiteUri do Google em lista de bloqueio deixa de ser site próprio.
    const wh = l.website ? host(l.website) : null
    if (wh && l.statusSite === 'site_proprio' && isBlockedDomain(wh)) {
      data = { ...data, statusSite: classifySite(l.website).kind, siteStatus: null, siteCheckReason: null }
      motivo = motivo ? `${motivo} + websiteUri` : 'websiteUri bloqueado'
    }
    if (!motivo) continue
    const next = { ...l, ...data } as typeof l
    const scoreNovo = computeLeadScore(next)
    rows.push({ lead: l.arenaName, foundWebsite: l.foundWebsite ?? '-', motivo, status: `${l.statusSite} -> ${next.statusSite}`, score: `${l.leadScore} -> ${scoreNovo}` })
    if (apply) await prisma.prospect.update({ where: { id: l.id }, data: { ...data, leadScore: scoreNovo } })
  }
  console.table(rows)
  console.log(`${rows.length} lead(s) ${apply ? 'atualizado(s)' : 'seriam atualizados (use --apply)'} de ${leads.length}`)
}

main().catch((e) => { console.error(e); process.exitCode = 1 }).finally(() => prisma.$disconnect())

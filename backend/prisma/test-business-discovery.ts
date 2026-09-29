// Exploratório: compara o que já temos (foundWebsite/statusSite) com o que a Business Discovery do Instagram
// devolve para cada lead com instagramHandle. NÃO altera statusSite nem leadScore — só lê e imprime.
// Uso: tsx prisma/test-business-discovery.ts [--limit=N]
import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { BusinessDiscoveryError, getBusinessDiscovery, type BusinessDiscoveryResult } from '../src/services/instagram-business-discovery.service'

const prisma = new PrismaClient()
const limit = Number(process.argv.find((a) => a.startsWith('--limit='))?.split('=')[1]) || undefined
const DELAY_MS = 300

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
function host(url: string | null | undefined): string | null {
  if (!url) return null
  try { return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, '').toLowerCase() } catch { return null }
}

async function main() {
  const leads = await prisma.prospect.findMany({ where: { instagramHandle: { not: null }, NOT: { instagramHandle: '' } }, orderBy: { createdAt: 'asc' }, ...(limit ? { take: limit } : {}) })
  const rows: Record<string, string | number>[] = []
  const count = { novo: 0, confirma: 0, diverge: 0, semSiteNaConta: 0, naoAchou: 0, erro: 0 }
  let rateLimited = false

  for (const l of leads) {
    // O que já tínhamos de site próprio: o achado na busca/bio ou o do Google, se classificado como site_proprio.
    const tinha = l.foundWebsite ?? (l.statusSite === 'site_proprio' ? l.siteUrl ?? l.website : null)
    let bd: BusinessDiscoveryResult | null = null
    let resultado: string
    if (rateLimited) {
      resultado = 'não consultado (rate limit)'
      count.erro++
    } else {
      try {
        bd = await getBusinessDiscovery(l.instagramHandle!)
      } catch (e) {
        if (e instanceof BusinessDiscoveryError) {
          if (e.kind === 'rate_limit') rateLimited = true
          console.error(`[${l.instagramHandle}] ${e.kind}: ${e.message}`)
          if (e.kind === 'config' || e.kind === 'auth') { console.error('Abortando: corrija o .env/token.'); process.exitCode = 1; break }
        } else throw e
      }
      await sleep(DELAY_MS)
      if (rateLimited && !bd) { resultado = 'rate limit'; count.erro++ }
      else if (!bd) { resultado = 'conta não achada (não Business/Creator ou não existe)'; count.naoAchou++ }
      else if (!bd.website) { resultado = 'achou conta, sem site no perfil'; count.semSiteNaConta++ }
      else if (!tinha) { resultado = 'SITE NOVO'; count.novo++ }
      else if (host(tinha) === host(bd.website)) { resultado = 'confirma'; count.confirma++ }
      else { resultado = 'site diferente do nosso'; count.diverge++ }
    }
    rows.push({
      lead: l.arenaName.slice(0, 30),
      '@': l.instagramHandle ?? '-',
      statusSite: l.statusSite,
      'nosso site': tinha ?? '-',
      fonte: l.foundWebsiteSource ?? '-',
      'site BD': bd?.website ?? '-',
      seguidores: bd?.followersCount ?? '-',
      posts: bd?.mediaCount ?? '-',
      resultado,
    })
  }

  console.table(rows)
  console.log(`\n${leads.length} lead(s) com @ consultados`)
  console.log(`- BD achou site que não tínhamos: ${count.novo}`)
  console.log(`- BD confirma o que já tínhamos: ${count.confirma}`)
  console.log(`- BD trouxe site diferente do nosso: ${count.diverge}`)
  console.log(`- Conta achada, mas sem site no perfil: ${count.semSiteNaConta}`)
  console.log(`- Não retornou nada (conta não achada): ${count.naoAchou}`)
  if (count.erro) console.log(`- Não consultados por erro/rate limit: ${count.erro}`)
}

main().catch((e) => { console.error(e); process.exitCode = 1 }).finally(() => prisma.$disconnect())

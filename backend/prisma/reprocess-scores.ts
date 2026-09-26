// Reprocessa telefone (E.164), grupos de mesmo dono e leadScore de todos os leads.
// Uso: tsx prisma/reprocess-scores.ts   (mostra o top 10 antes e depois)
import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { parsePhone } from '../src/services/phone.service'
import { syncOwnerGroups } from '../src/services/owner-group.service'

const prisma = new PrismaClient()

async function top(label: string) {
  const leads = await prisma.prospect.findMany({ orderBy: [{ leadScore: 'desc' }, { avaliacao: 'desc' }], take: 10 })
  console.log(label)
  console.table(leads.map((l, i) => ({ '#': i + 1, lead: l.arenaName, cidade: l.city, score: l.leadScore, tel: l.phoneMobile === true ? 'celular' : l.phoneMobile === false ? 'fixo' : '?', aval: l.numAvaliacoes, site: l.statusSite, grupo: l.ownerGroupId ? 'sim' : '-' })))
}

async function main() {
  await top('Top 10 ANTES')
  const leads = await prisma.prospect.findMany({ select: { id: true, whatsapp: true, phoneE164: true } })
  const phones = new Set<string>()
  for (const l of leads) {
    let e164 = l.phoneE164
    if (!e164 && l.whatsapp) {
      const parsed = parsePhone([l.whatsapp])
      if (parsed) {
        e164 = parsed.e164
        await prisma.prospect.update({ where: { id: l.id }, data: { phoneE164: parsed.e164, phoneCountry: parsed.country, phoneMobile: parsed.isMobile } })
      }
    }
    if (e164) phones.add(e164)
  }
  await syncOwnerGroups([...phones])
  const groups = await prisma.prospect.groupBy({ by: ['ownerGroupId'], where: { ownerGroupId: { not: null } }, _count: true })
  console.log(`${phones.size} telefone(s), ${groups.length} grupo(s) de mesmo dono:`, groups.map((g) => `${g.ownerGroupId} (${g._count})`).join(', ') || '-')
  await top('Top 10 DEPOIS')
}

main().catch((e) => { console.error(e); process.exitCode = 1 }).finally(() => prisma.$disconnect())

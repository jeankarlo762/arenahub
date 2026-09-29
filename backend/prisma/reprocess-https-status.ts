// Reclassifica leads com statusSite sem_https/certificado_invalido: refaz a checagem (nome/telefone no site)
// e passa para site_proprio (ou verificar se o site não bate com o negócio). O problema de HTTPS/certificado
// continua registrado em siteStatus/siteCheckReason. Recalcula o leadScore. Campos manuais são preservados.
// Uso: tsx prisma/reprocess-https-status.ts [--apply]   (sem --apply é simulação)
import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { classifyPresencaDigital } from '../src/services/site-classifier.service'
import { computeLeadScore } from '../src/services/lead-score.service'

const prisma = new PrismaClient()
const apply = process.argv.includes('--apply')

async function main() {
  const leads = await prisma.prospect.findMany({ where: { statusSite: { in: ['sem_https', 'certificado_invalido'] } } })
  const groupIds = [...new Set(leads.map((l) => l.ownerGroupId).filter((g): g is string => !!g))]
  const groups = groupIds.length ? await prisma.prospect.groupBy({ by: ['ownerGroupId'], where: { ownerGroupId: { in: groupIds } }, _count: true }) : []
  const groupSize = new Map(groups.map((g) => [g.ownerGroupId, g._count]))

  const rows: Record<string, string>[] = []
  let atualizados = 0
  for (const l of leads) {
    const r = await classifyPresencaDigital(l.website ?? l.siteUrl, l.arenaName, l.whatsapp)
    // Só aceita o resultado se o site respondeu e foi avaliado; falha de rede passageira não rebaixa o lead.
    if (r.status !== 'site_proprio' && r.status !== 'verificar') {
      rows.push({ lead: l.arenaName, site: l.siteUrl ?? '-', status: `${l.statusSite} (mantido: recheck deu ${r.status})`, score: String(l.leadScore) })
      continue
    }
    const data = {
      statusSite: r.status,
      siteUrl: r.siteUrl,
      siteStatus: r.siteStatus ?? l.siteStatus,
      siteCheckReason: r.siteCheckReason ?? l.siteCheckReason,
    }
    const next = { ...l, ...data } as typeof l
    const leadScore = computeLeadScore({ ...next, ownerGroupSize: next.ownerGroupId ? groupSize.get(next.ownerGroupId) ?? 1 : 1 })
    rows.push({ lead: l.arenaName, site: r.siteUrl ?? '-', status: `${l.statusSite} -> ${r.status}`, score: `${l.leadScore} -> ${leadScore}` })
    atualizados++
    if (apply) await prisma.prospect.update({ where: { id: l.id }, data: { ...data, leadScore } })
  }
  console.table(rows)
  console.log(`${atualizados} lead(s) ${apply ? 'atualizado(s)' : 'seriam atualizados (use --apply)'} de ${leads.length} com sem_https/certificado_invalido`)
}

main().catch((e) => { console.error(e); process.exitCode = 1 }).finally(() => prisma.$disconnect())

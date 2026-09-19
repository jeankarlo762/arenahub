// Migra os Prospects antigos pro modelo novo de Leads por nicho:
//  - cria o nicho "Arenas Esportivas" e associa as linhas sem nicho a ele
//  - converte status antigo (PROSPECT/CONTACTED/...) pro novo (nao_contatado/...)
//  - converte o alvo (targetStatus) das Campanhas existentes pros status novos
//  - classifica statusSite/destinoReal a partir do campo website, com a MESMA
//    lógica do fluxo de busca (lista de bloqueio + segue redirecionamento)
// Idempotente: só mexe em linhas com nichoId nulo.
import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { classifySite } from '../src/services/site-classifier.service'

const prisma = new PrismaClient()

const STATUS_MAP: Record<string, string> = {
  PROSPECT: 'nao_contatado',
  CONTACTED: 'contatado',
  NOT_INTERESTED: 'recusado',
  CONVERTED: 'fechado',
}

// Independe dos prospects: campanhas antigas guardam o status-alvo antigo.
async function migrateCampaignTargets() {
  for (const [oldStatus, newStatus] of Object.entries(STATUS_MAP)) {
    const { count } = await prisma.campaign.updateMany({ where: { targetStatus: oldStatus }, data: { targetStatus: newStatus } })
    if (count) console.log(`Campanhas: ${count} com alvo ${oldStatus} → ${newStatus}`)
  }
}

async function main() {
  await migrateCampaignTargets()
  const legacy = await prisma.prospect.findMany({ where: { nichoId: null } })
  if (legacy.length === 0) {
    console.log('Nada a migrar.')
    return
  }
  const nicho = await prisma.nicho.upsert({
    where: { nome: 'Arenas Esportivas' },
    update: {},
    create: { nome: 'Arenas Esportivas' },
  })

  const counts: Record<string, number> = {}
  for (const p of legacy) {
    const { statusSite, destinoReal } = await classifySite(p.website)
    counts[statusSite] = (counts[statusSite] ?? 0) + 1
    await prisma.prospect.update({
      where: { id: p.id },
      data: {
        nichoId: nicho.id,
        status: STATUS_MAP[p.status] ?? p.status,
        statusSite,
        destinoReal,
      },
    })
  }
  console.log(`Migrados ${legacy.length} prospects → nicho "${nicho.nome}"`, counts)
}

main().catch((e) => { console.error(e); process.exit(1) }).finally(() => prisma.$disconnect())

// Remapeia o statusSite antigo (sem_nada/so_link_rede/redireciona_rede) pra
// nova taxonomia (sem_site/so_redes) e copia destinoReal -> siteUrl. Rodar
// uma vez após o deploy do schema novo (deploy usa `prisma db push`, que só
// sincroniza colunas — não roda UPDATEs, por isso este script separado, no
// mesmo padrão de migrate-prospects-to-leads.ts). Idempotente.
import 'dotenv/config'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const STATUS_MAP: Record<string, string> = {
  sem_nada: 'sem_site',
  so_link_rede: 'so_redes',
  redireciona_rede: 'so_redes',
}

async function main() {
  for (const [oldStatus, newStatus] of Object.entries(STATUS_MAP)) {
    const { count } = await prisma.prospect.updateMany({ where: { statusSite: oldStatus }, data: { statusSite: newStatus } })
    if (count) console.log(`Prospects: ${count} com statusSite ${oldStatus} → ${newStatus}`)
  }
  // updateMany não permite copiar coluna->coluna — faz linha a linha.
  const rows = await prisma.prospect.findMany({
    where: { destinoReal: { not: null }, siteUrl: null },
    select: { id: true, destinoReal: true },
  })
  for (const r of rows) {
    await prisma.prospect.update({ where: { id: r.id }, data: { siteUrl: r.destinoReal, fonte: 'maps' } })
  }
  if (rows.length) console.log(`Prospects: ${rows.length} com siteUrl preenchido a partir de destinoReal`)
  else console.log('Nada a migrar em siteUrl.')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())

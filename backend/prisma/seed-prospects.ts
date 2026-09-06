// Importa a base de prospecção (Comercial > Prospecção) a partir de
// prisma/data/prospects-seed.json — extraído da planilha "PIPELINE
// COMERCIAL" (Google Sheets exportado em HTML), filtrando só os contatos
// com nome da arena e WhatsApp reais (o resto da planilha tem muita linha
// "Não identificado"). Idempotente: identifica duplicata por
// arenaName+whatsapp, não recria o que já existe.
import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import prospectsData from './data/prospects-seed.json'

const prisma = new PrismaClient()

interface ProspectSeedRow {
  arenaName: string
  state: string | null
  city: string | null
  address: string | null
  contactName: string | null
  whatsapp: string
  instagram: string | null
  website: string | null
  googleMapsUrl: string | null
  sports: string | null
  courtsInfo: string | null
  currentSystem: string | null
  notes: string | null
}

async function main() {
  const rows = prospectsData as ProspectSeedRow[]
  let created = 0
  let skipped = 0

  for (const row of rows) {
    const existing = await prisma.prospect.findFirst({
      where: { arenaName: row.arenaName, whatsapp: row.whatsapp },
      select: { id: true },
    })
    if (existing) {
      skipped++
      continue
    }
    await prisma.prospect.create({ data: row })
    created++
  }

  console.log(`✅ Prospecção: ${created} contato(s) criado(s), ${skipped} já existiam.`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())

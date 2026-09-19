// Migração única: o status antigo "contatado" virou "contato_1" (cadência
// Contato 1 -> 2 -> 3 -> Sem retorno). Converte leads e campanhas já criadas.
// Seguro rodar mais de uma vez.
import 'dotenv/config'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const leads = await prisma.prospect.updateMany({ where: { status: 'contatado' }, data: { status: 'contato_1' } })
  const campaigns = await prisma.campaign.updateMany({ where: { targetStatus: 'contatado' }, data: { targetStatus: 'contato_1' } })
  console.log(`Leads: ${leads.count} convertido(s) | Campanhas: ${campaigns.count} convertida(s)`)
}

main()
  .catch((err) => { console.error(err); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())

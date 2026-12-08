/**
 * Backfill único: deixa os nomes de pessoa JÁ SALVOS com a primeira letra de cada palavra maiúscula
 * ("JOÃO DA SILVA" → "João da Silva"). Gravações novas já saem assim pelo middleware em
 * src/shared/config/database.ts; este script corrige o que foi salvo antes.
 *
 * Idempotente e não roda sozinho no deploy. Por padrão só mostra o que mudaria; com --apply grava:
 *   npx tsx prisma/normalize-person-names.ts            # simulação
 *   npx tsx prisma/normalize-person-names.ts --apply    # grava
 */
import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { PERSON_NAME_FIELDS, formatPersonNameFields } from '../src/shared/lib/person-name'

// Cliente sem os middlewares do app: o script atualiza só o que precisa, com o valor já formatado.
const prisma = new PrismaClient()
const apply = process.argv.includes('--apply')

function delegate(model: string) {
  const key = model.charAt(0).toLowerCase() + model.slice(1)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (prisma as any)[key]
}

async function main() {
  let total = 0
  for (const [model, fields] of Object.entries(PERSON_NAME_FIELDS)) {
    const select = Object.fromEntries([['id', true], ...fields.map((f) => [f, true]), ...(model === 'Booking' ? [['rotating', true]] : [])])
    const rows: Record<string, unknown>[] = await delegate(model).findMany({ select })
    let changed = 0
    for (const row of rows) {
      const data: Record<string, unknown> = Object.fromEntries(fields.map((f) => [f, row[f]]))
      if (model === 'Booking') data.rotating = row.rotating
      formatPersonNameFields(model, data)
      delete data.rotating
      const diff = Object.fromEntries(Object.entries(data).filter(([f, v]) => v !== row[f]))
      if (Object.keys(diff).length === 0) continue
      changed++
      if (changed <= 5) console.log(`  ${model} ${row.id}:`, fields.map((f) => `${String(row[f])} → ${String(data[f])}`).join(' | '))
      if (apply) await delegate(model).update({ where: { id: row.id }, data: diff })
    }
    total += changed
    console.log(`${model}: ${changed} de ${rows.length} registro(s) ${apply ? 'corrigido(s)' : 'mudariam'}`)
  }
  console.log(apply ? `✅ ${total} registro(s) corrigido(s)` : `Simulação: ${total} registro(s) mudariam. Rode com --apply para gravar.`)
}

main()
  .catch((err) => { console.error(err); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())

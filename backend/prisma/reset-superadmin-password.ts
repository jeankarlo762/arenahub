/**
 * Credential rotation: sets a user's password (default: SUPERADMIN).
 * Run with: npx tsx prisma/reset-superadmin-password.ts <nova-senha> [email]
 * Points at whatever DATABASE_URL is active in the environment it runs in
 * (local .env, or the production value when run via `railway run`).
 * The password is passed as an argument on purpose — never hardcode a real
 * credential into a file that gets committed to git.
 */
import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

const NEW_PASSWORD = process.argv[2]
const EMAIL = process.argv[3] || 'superadmin@quadras.com'

async function main() {
  if (!NEW_PASSWORD || NEW_PASSWORD.length < 6) {
    console.error('Uso: npx tsx prisma/reset-superadmin-password.ts <nova-senha> [email]')
    process.exit(1)
  }

  const passwordHash = await bcrypt.hash(NEW_PASSWORD, 8)
  const user = await prisma.user.update({
    where: { email: EMAIL },
    data: { passwordHash },
  })
  console.log(`✅ Senha atualizada para ${user.email} (id ${user.id})`)
}

main()
  .catch((e) => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())

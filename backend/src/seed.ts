import { PrismaClient } from '@prisma/client'
import crypto from 'crypto'
import { hashPassword } from './utils/password'

export async function initSeedIfNeeded(prisma: PrismaClient): Promise<void> {
  const userCount = await prisma.user.count()
  if (userCount > 0) return // already seeded

  console.log('🌱 First boot — seeding super admin...')

  // Super Admin — único registro criado no primeiro boot, com senha aleatória
  // (nunca fixa no código: uma senha hardcoded ficaria ativa em produção até
  // alguém trocá-la manualmente). Impresso uma única vez aqui no log de boot.
  // NENHUM tenant/arena é criado automaticamente: as arenas são cadastradas
  // manualmente pelo super admin. O sistema pode operar com zero tenants.
  const temporaryPassword = crypto.randomBytes(12).toString('base64url')

  await prisma.user.upsert({
    where: { email: 'superadmin@quadras.com' },
    update: {},
    create: {
      name: 'Super Admin',
      email: 'superadmin@quadras.com',
      passwordHash: await hashPassword(temporaryPassword),
      role: 'SUPERADMIN',
      active: true,
    },
  })

  console.log('✅ Seed concluído — super admin criado, nenhum tenant criado.')
  console.log('🔑 Login: superadmin@quadras.com')
  console.log(`🔑 Senha temporária (troque no primeiro login): ${temporaryPassword}`)
}

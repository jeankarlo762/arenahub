import { execSync } from 'node:child_process'

/**
 * Prepara o banco dos testes e2e do front (Playwright): recria o schema e cria
 * a arena "e2e" (admin admin-e2e@teste.com / senha-forte-123, uma quadra).
 * Uso: DATABASE_URL=postgresql://... npm run test:e2e-seed
 */
async function main() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL não definida')
  if (/railway|rlwy|amazonaws|supabase|neon\.tech/i.test(url)) {
    throw new Error('DATABASE_URL parece um banco hospedado. Use um Postgres descartável (local ou do CI).')
  }
  execSync('npx prisma db push --force-reset --skip-generate', {
    stdio: 'inherit',
    env: { ...process.env, PRISMA_HIDE_UPDATE_MESSAGE: '1' },
  })
  // Importa depois do reset para o client conectar no schema novo.
  const { createArena } = await import('./fixtures')
  const { prisma } = await import('../shared/config/database')
  const arena = await createArena('e2e')
  console.log(`Arena e2e criada: ${arena.user.email} / ${arena.password} (slug ${arena.tenant.bookingSlug})`)
  await prisma.$disconnect()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})

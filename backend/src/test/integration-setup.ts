import { execSync } from 'node:child_process'

/** Recria o schema do zero no banco de teste antes da suíte de integração. */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL
  if (!url) throw new Error('TEST_DATABASE_URL não definida')
  if (/railway|rlwy|amazonaws|supabase|neon\.tech/i.test(url)) {
    throw new Error('TEST_DATABASE_URL parece um banco hospedado. Use um Postgres descartável (local ou do CI).')
  }
  execSync('npx prisma db push --force-reset --skip-generate', {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: '1' },
  })
}

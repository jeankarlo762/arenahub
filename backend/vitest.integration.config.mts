import { defineConfig } from 'vitest/config'

// Testes de integração: rodam as rotas de verdade (app.inject) contra um Postgres descartável.
// Uso: TEST_DATABASE_URL=postgresql://... npm run test:integration
// NUNCA aponte para produção: o setup apaga e recria as tabelas.
const url = process.env.TEST_DATABASE_URL
if (!url) throw new Error('Defina TEST_DATABASE_URL com um Postgres descartável para os testes de integração')

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.int.test.ts'],
    globalSetup: ['./src/test/integration-setup.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 120_000,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: url,
      JWT_SECRET: 'integration-secret-aaaaaaaaaaaaaaaaaaaaaaaaaa',
      JWT_REFRESH_SECRET: 'integration-refresh-secret-aaaaaaaaaaaaaaaaa',
      GOOGLE_PLACES_QUOTA_RESET: 'FIXED',
      TAVILY_QUOTA_RESET: 'FIXED',
      META_QUOTA_RESET: 'FIXED',
    },
  },
})

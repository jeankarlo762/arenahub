import { defineConfig, devices } from '@playwright/test'

// Testes e2e dos fluxos principais. Precisam da API rodando (porta 3001) com o
// banco preparado por `npm run test:e2e-seed` no backend. O front sobe sozinho
// via `vite preview` (rode `npm run build` antes). Ver README, seção Testes.
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : undefined,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run preview -- --strictPort',
    url: 'http://localhost:4173/login',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
})

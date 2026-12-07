import { defineConfig } from 'vitest/config'

// Testes unitários rodam sem banco/serviços externos reais — as poucas
// funções puras testadas aqui (utils/date.ts, rental-billing.service.ts)
// não fazem I/O, mas importar esses módulos ainda passa pela cadeia de
// config/env.ts (validação de variáveis obrigatórias) por causa de imports
// transitivos (ex.: whatsapp.service -> whatsapp-cloud.service -> crypto.ts
// -> config/env.ts). Sem essas variáveis o processo de teste morreria no
// import (env.ts chama process.exit(1) se faltar algo) — por isso valores
// fake, só pra passar a validação, nunca usados de verdade.
export default defineConfig({
  test: {
    environment: 'node',
    // O Vitest 4+ não ignora mais `dist/` por padrão: sem isto, depois de um build os testes compilados rodam de novo.
    include: ['src/**/*.test.ts'],
    exclude: ['src/**/*.int.test.ts'],
    setupFiles: ['./src/test-no-network.ts'],
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
      JWT_SECRET: 'test-secret-not-used-aaaaaaaaaaaaaaaaaaaaaaaa',
      JWT_REFRESH_SECRET: 'test-refresh-secret-not-used-aaaaaaaaaaaaaaa',
      // Ciclo de reset é obrigatório em produção (api-quota); nos testes o padrão é FIXED (os testes de ciclo sobrescrevem).
      GOOGLE_PLACES_QUOTA_RESET: 'FIXED',
      TAVILY_QUOTA_RESET: 'FIXED',
      META_QUOTA_RESET: 'FIXED',
    },
  },
})

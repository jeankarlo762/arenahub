import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { acceptPrivacy, ARENA_SLUG, login } from './helpers'

// Páginas públicas (onde o jogador chega pelo celular) e as telas mais usadas
// pela arena não podem ter problema de acessibilidade grave ou crítico.
async function seriousViolations(page: import('@playwright/test').Page) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  return result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.help} -> ${v.nodes.slice(0, 4).map((n) => n.html.slice(0, 160)).join(' | ')}`)
}

test.beforeEach(async ({ page }) => {
  await acceptPrivacy(page)
})

for (const path of ['/login', `/agendamento/${ARENA_SLUG}`, '/privacidade', '/termos']) {
  test(`acessibilidade: ${path}`, async ({ page }) => {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    expect(await seriousViolations(page)).toEqual([])
  })
}

// Um login só para todas as telas: o login tem limite de tentativas por minuto.
test.describe('telas logadas', () => {
  test.describe.configure({ mode: 'serial' })
  let context: import('@playwright/test').BrowserContext
  let page: import('@playwright/test').Page

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext({ locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' })
    page = await context.newPage()
    await acceptPrivacy(page)
    await login(page)
  })

  test.afterAll(async () => {
    await context.close()
  })

  for (const path of ['/', '/bookings', '/courts', '/clients', '/rentals', '/comandas', '/tournaments', '/financial', '/marketing', '/reports', '/settings', '/minha-conta', '/suporte', '/bar']) {
    test(`acessibilidade (logado): ${path}`, async () => {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      expect(await seriousViolations(page)).toEqual([])
    })
  }
})

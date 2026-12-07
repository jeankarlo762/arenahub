import { expect, type Page } from '@playwright/test'

// Dados criados por `npm run test:e2e-seed` no backend.
export const ADMIN = { email: 'admin-e2e@teste.com', password: 'senha-forte-123' }
export const ARENA_SLUG = 'arena-e2e'
export const COURT_NAME = 'Quadra e2e'

/** Esconde o aviso de privacidade, que cobre a parte de baixo da tela. */
export async function acceptPrivacy(page: Page) {
  await page.addInitScript(() => localStorage.setItem('mt_privacy_accepted', '1'))
}

export async function login(page: Page) {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(ADMIN.email)
  await page.getByLabel('Senha', { exact: true }).fill(ADMIN.password)
  await page.getByRole('button', { name: /entrar/i }).click()
  await expect(page).not.toHaveURL(/\/login/)
}

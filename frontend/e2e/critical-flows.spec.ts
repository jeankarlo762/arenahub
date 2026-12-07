import { expect, test } from '@playwright/test'
import { acceptPrivacy, ARENA_SLUG, COURT_NAME, login } from './helpers'

test.beforeEach(async ({ page }) => {
  await acceptPrivacy(page)
})

test('login, sessão sobrevive ao recarregar e logout encerra', async ({ page, context }) => {
  await login(page)

  // Tokens não ficam acessíveis ao JavaScript da página (sessão em cookie httpOnly).
  expect(await page.evaluate(() => document.cookie)).toBe('')
  const cookies = await context.cookies()
  expect(cookies.find((c) => c.name === 'arenahub_rt')?.httpOnly).toBe(true)

  await page.reload()
  await expect(page).not.toHaveURL(/\/login/)

  await page.getByRole('button', { name: /sair/i }).first().click()
  await expect(page).toHaveURL(/\/login/)
  await page.goto('/')
  await expect(page).toHaveURL(/\/login/)
})

test('senha errada mostra erro e não entra', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill('admin-e2e@teste.com')
  await page.getByLabel('Senha', { exact: true }).fill('senha-errada-123')
  await page.getByRole('button', { name: /entrar/i }).click()
  await expect(page).toHaveURL(/\/login/)
  await expect(page.getByText(/inválid|incorret/i).first()).toBeVisible()
})

test('a quadra aparece na tela de quadras', async ({ page }) => {
  await login(page)
  await page.goto('/courts')
  await expect(page.getByText(COURT_NAME).first()).toBeVisible()
})

test('link público de agendamento abre sem login', async ({ page }) => {
  await page.goto(`/agendamento/${ARENA_SLUG}`)
  await expect(page.getByText('Arena e2e').first()).toBeVisible()
})

test('rota protegida sem sessão volta para o login', async ({ page }) => {
  await page.goto('/financial')
  await expect(page).toHaveURL(/\/login/)
})

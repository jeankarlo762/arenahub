import { expect, test } from '@playwright/test'
import { acceptPrivacy, ARENA_SLUG } from './helpers'

test.beforeEach(async ({ page }) => {
  await acceptPrivacy(page)
})

test('cliente reserva pelo link público e o horário fica ocupado', async ({ page }) => {
  await page.goto(`/agendamento/${ARENA_SLUG}`)

  // Um dia alguns dias à frente: todos os horários dele estão no futuro.
  const days = page.getByRole('button', { name: /^(DOM|SEG|TER|QUA|QUI|SEX|SÁB)\s*\d+$/ })
  const dayLabel = (await days.nth(5).innerText()).replace(/\s+/g, ' ')
  const day = page.getByRole('button', { name: dayLabel })
  await day.click()

  // Só horários livres (os ocupados aparecem como "HH:00 ocupado").
  const slot = page.getByRole('button', { name: /^\d{2}:00\s+R\$/ }).last()
  const time = (await slot.innerText()).slice(0, 5)
  await slot.click()
  await page.getByRole('button', { name: 'Continuar' }).click()

  await page.locator('#pb-name').fill('Cliente Teste E2E')
  await page.locator('#pb-phone').fill('11987654321')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Reservar horário' }).click()

  await expect(page.getByText('Reserva confirmada!')).toBeVisible()
  await expect(page.getByText(new RegExp(`${time} às`))).toBeVisible()

  // O mesmo horário passa a aparecer como ocupado.
  await page.getByRole('button', { name: 'Fazer outra reserva' }).click()
  await day.click()
  await expect(page.getByRole('button', { name: /^\d{2}:00\s/ }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: `${time} ocupado` })).toBeDisabled()
})

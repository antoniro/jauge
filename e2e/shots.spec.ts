// Saves screenshots of the key screens into shots/<phone|wide>/ for visual inspection, with no comparison.
import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { mapAtRest, openAtBrossard, openWithPosition } from './support.ts'

const frontCard = (page: Page) => page.locator('article[data-on]')
const detailsButton = (page: Page) =>
  frontCard(page).getByRole('button', { name: /Voir les détails|Replier|Fermer les détails/ })

const showAs = async (page: Page, view: 'Liste' | 'Fiches') => {
  const side = page.getByRole('radio', { name: view, exact: true })
  await side.click()
  await expect(side).toBeChecked()
}

const openList = async (page: Page, wide: boolean) => {
  if (!wide) return page.getByRole('button', { name: 'Liste', exact: true }).click()
  await expect(page.locator('.column-count')).toBeVisible()
  if (await page.getByRole('radiogroup', { name: 'Affichage des stations' }).count()) await showAs(page, 'Liste')
}

const save = (page: Page, info: TestInfo, name: string) =>
  page.screenshot({ path: `shots/${info.project.name}/${name}.png`, animations: 'disabled' })

test('main screen', async ({ page }, info) => {
  await openWithPosition(page)
  await expect(frontCard(page)).toContainText('Le meilleur plein')
  await mapAtRest(page)
  await save(page, info, 'main')
})

test('unfolded card', async ({ page }, info) => {
  await openWithPosition(page)
  await mapAtRest(page)
  await detailsButton(page).click()
  await expect(frontCard(page).locator('.price-chart-line path.step')).toHaveCount(1)
  await save(page, info, 'unfolded')
})

test('ranked list', async ({ page }, info) => {
  await openWithPosition(page)
  await mapAtRest(page)
  await expect(frontCard(page)).toContainText('Le meilleur plein')
  await openList(page, info.project.name === 'wide')
  await expect(page.locator('.station-list .list-row').first()).toBeVisible()
  await save(page, info, 'list')
})

test('settings', async ({ page }, info) => {
  await openWithPosition(page)
  await mapAtRest(page)
  await page.getByRole('button', { name: 'Réglages' }).click()
  await expect(page.getByRole('dialog', { name: 'Réglages' })).toBeVisible()
  await save(page, info, 'settings')
})

test('place overview', async ({ page }, info) => {
  await openAtBrossard(page)
  await mapAtRest(page)
  await openList(page, info.project.name === 'wide')
  await expect(page.locator('.station-list .list-row.plain').first()).toBeVisible()
  await save(page, info, 'place-overview')
})

test('place search', async ({ page }, info) => {
  await openAtBrossard(page)
  await mapAtRest(page)
  await page.getByRole('button', { name: /Changer d’endroit/ }).click()
  await expect(
    page.getByRole('dialog', { name: 'Choisir un endroit' }).getByRole('button', { name: 'Ma position' }),
  ).toBeVisible()
  await save(page, info, 'place-search')
})

test('reference with a better station', async ({ page }, info) => {
  const wide = info.project.name === 'wide'
  await openWithPosition(page)
  await mapAtRest(page)
  await openList(page, wide)
  await page.locator('.station-list .list-row').last().click()
  if (wide) {
    await showAs(page, 'Fiches')
    await detailsButton(page).click()
    await frontCard(page).getByRole('button', { name: 'Ma référence' }).click()
    await expect(frontCard(page)).toContainText('Ta référence')
    await detailsButton(page).click()
    await expect(detailsButton(page)).toHaveAttribute('aria-expanded', 'false')
  }
  await expect(frontCard(page).locator('.card-savings')).toContainText('Il y a mieux')
  await mapAtRest(page)
  await save(page, info, 'reference-better')
})

test.describe('dark mode', () => {
  test.use({ colorScheme: 'dark' })

  test('dark main screen', async ({ page }, info) => {
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    await mapAtRest(page)
    await save(page, info, 'dark-main')
  })
})

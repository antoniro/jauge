import { expect, test } from '@playwright/test'
import {
  DATA,
  dragMap,
  FEED,
  feedAsOf,
  hold,
  mapAtRest,
  openAtBrossard,
  openFromFurtherOut,
  openWithPosition,
  prepare,
  type Saved,
  stationsAsOf,
  stationsUnchangedSince,
} from './support.ts'

type Page = import('@playwright/test').Page
type Locator = import('@playwright/test').Locator
const cards = (page: Page) => page.locator('article')
const frontCard = (page: Page) => page.locator('article[data-on]')
/**
 * A wide screen (a computer) shows the ranked stations in a column, as cards ("Fiches", what a window this tall
 * opens on) or as a list ("Liste"): one of the two at a time.
 */
const showAs = async (page: Page, view: 'Liste' | 'Fiches') => {
  const side = page.getByRole('radio', { name: view, exact: true })
  await side.click()
  await expect(side).toBeChecked()
}
/**
 * Brings the list in view. On a phone it opens over the map. On a wide screen it is one of the two views of the
 * column when stations are ranked, and all there is in the overview of a place.
 */
const openList = async (page: Page, wide: boolean) => {
  if (!wide) return page.getByRole('button', { name: 'Liste', exact: true }).click()
  await expect(page.locator('.column-count')).toBeVisible()
  if (await page.getByRole('radiogroup', { name: 'Affichage des stations' }).count()) await showAs(page, 'Liste')
}
/**
 * Clicks a row of the list, and comes back to the cards. On a phone that picks the station: one without a card
 * becomes the reference. On a wide screen it only selects it, whatever the station.
 */
const clickRow = async (page: Page, wide: boolean, row: Locator) => {
  await openList(page, wide)
  await row.click()
  if (wide) await showAs(page, 'Fiches')
}
/** The ranked row of that rank ("3. Esso, …"). */
const rowAt = (page: Page, rank: number) => page.locator('.station-list .list-row').nth(rank - 1)
const lastRow = (page: Page) => page.locator('.station-list .list-row').last()
/** The button that opens the details of the card in front, and closes them. */
const detailsButton = (page: Page) =>
  frontCard(page).getByRole('button', { name: /Voir les détails|Replier|Fermer les détails/ })
/**
 * Makes the station of a row without a card the reference. On a phone a tap on the row does it. On a wide screen
 * the row only selects it: "Ma référence", in its details, does.
 */
const makeReference = async (page: Page, wide: boolean, row: Locator) => {
  await clickRow(page, wide, row)
  if (wide) {
    await detailsButton(page).click()
    await frontCard(page).getByRole('button', { name: 'Ma référence' }).click()
    await expect(frontCard(page)).toContainText('Ta référence')
    await detailsButton(page).click()
    await expect(detailsButton(page)).toHaveAttribute('aria-expanded', 'false')
  }
  await expect(frontCard(page)).toContainText('Ta référence')
}
/** The rows of the overview of a place, by posted price. */
const overviewRows = (page: Page) => page.locator('.station-list .list-row.plain')
/**
 * In the overview of a place, starts from the station of that row: it becomes the starting point and the
 * reference. On a phone a tap on the row does it; on a wide screen the row is selected, then "Partir d'ici".
 */
const startFrom = async (page: Page, wide: boolean, nth: number) => {
  await openList(page, wide)
  await overviewRows(page).nth(nth).click()
  if (wide) await page.locator('.row-start[data-open]').getByRole('button', { name: 'Partir d’ici' }).click()
}
/** The fill-up button in the top row ("Régulier | 50 L"), and the menu that drops from it. */
const fillButton = (page: Page) => page.getByRole('button', { name: /^Ton plein/ })
const fillMenu = (page: Page) => page.getByRole('dialog', { name: /^Ton plein/ })
/** Changes the fuel or the litres in the menu under the fill-up button, opened for the change and closed after it. */
const changeFillUp = async (page: Page, change: () => Promise<void>) => {
  await fillButton(page).click()
  await change()
  await page.keyboard.press('Escape')
  await expect(fillMenu(page)).toBeHidden()
}
const litres = async (page: Page, direction: 'moins' | 'plus', times = 1) =>
  changeFillUp(page, async () => {
    for (let i = 0; i < times; i++) await page.getByRole('button', { name: `5 litres de ${direction}` }).click()
  })
const fuel = async (page: Page, name: 'Régulier' | 'Super' | 'Diesel') =>
  changeFillUp(page, () => fillMenu(page).getByRole('radio', { name }).click())
/** The card in front says how many litres its amount is for: "sur ton plein de 50 L". */
const expectCardLitres = async (page: Page, howMany: number) => {
  await expect(frontCard(page).locator('.saving-words')).toContainText('sur ton plein')
  await expect(frontCard(page).locator('.saving-words .odometer')).toHaveAttribute('aria-label', String(howMany))
}
/** What the top of the screen says the fill-up is: the fuel picked and the litres. */
const expectFillUp = async (page: Page, name: string, howMany: number) =>
  expect(fillButton(page)).toHaveAccessibleName(`Ton plein : ${name}, ${howMany} litres. Changer`)
/** Long drags to the left: the map ends up far enough from the starting point for "Chercher ici". */
const awayFromStart = async (page: Page) => {
  const { width } = page.viewportSize()!
  // On wide the column covers the left ~420 px, so drag across the open map on the right; on phone, edge to edge.
  const endX = width >= 1200 ? 460 : 20
  const drags = width >= 1200 ? 2 : 3
  for (let i = 0; i < drags; i++) {
    await dragMap(
      page,
      { x: width - 25, y: 200 },
      { x: endX, y: 215 },
      { restBefore: i === 0, restAfter: i === drags - 1 },
    )
  }
}

test.describe('first open', () => {
  test('says what Jauge does and asks where to look', { tag: ['@smoke', '@both'] }, async ({ page }) => {
    await prepare(page)
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('moins cher')
    await expect(page.getByRole('button', { name: 'Autour de moi' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Choisir un endroit' })).toBeVisible()
  })

  test('a refused position opens the place search instead of guessing', async ({ page }) => {
    await prepare(page)
    await page.goto('/')
    await page.getByRole('button', { name: 'Autour de moi' }).click()
    await expect(page.getByRole('dialog', { name: 'Choisir un endroit' })).toBeVisible()
    await expect(cards(page)).toHaveCount(0)
  })

  test('nothing is ranked before a position or a place is known', async ({ page }) => {
    await prepare(page)
    await page.addInitScript(() => localStorage.setItem('jauge.start', JSON.stringify({ at: 'position' })))
    await page.goto('/') // the browser will refuse the position
    await expect(page.getByRole('dialog', { name: 'Choisir un endroit' })).toBeVisible()
    await expect(cards(page)).toHaveCount(0)
    await expect(page.getByText(/à moins de \d+ km|autour de/)).toHaveCount(0) // no list either
  })
})

test.describe('the tour', () => {
  const words = (page: Page) => page.locator('.tour-words')
  /** The stop on screen: its title, and where it is in the tour ("2 / 3"). */
  const expectStop = async (page: Page, title: string, count: string) => {
    await expect(words(page).getByRole('heading', { name: title })).toBeVisible()
    await expect(words(page).locator('.tour-count')).toHaveText(count)
  }
  const next = (page: Page) =>
    words(page)
      .getByRole('button', { name: /^(Suivant|Compris|Plus tard)$/ })
      .click()
  /** Long enough for a tour that would start to have started (state/tour.ts, SETTLED_MS). */
  const noTour = async (page: Page) => {
    await mapAtRest(page)
    await page.waitForTimeout(1200)
    await expect(words(page)).toHaveCount(0)
  }

  test('around the person: the reference, the fill-up, the settings; then never again', async ({ page }) => {
    await openWithPosition(page, { tour: true })
    await expectStop(page, 'Ta station de référence', '1 / 3')
    await expect(words(page)).toContainText('dans un rayon donné')
    await expect(words(page)).toContainText('« Ma référence »')
    // the card in front is not the reference: the light is on its "vs" row, which names it
    const row = (await frontCard(page).locator('.compare-row').boundingBox())!
    const light = (await page.locator('.tour-light').boundingBox())!
    expect(Math.abs(light.y - (row.y - 6))).toBeLessThan(3)
    await expect(page).toHaveScreenshot('tour-reference.png')
    // nothing under the tour answers: a click on the settings button does not open them
    const gear = (await page.getByRole('button', { name: 'Réglages' }).boundingBox())!
    await page.mouse.click(gear.x + gear.width / 2, gear.y + gear.height / 2)
    await expect(page.getByRole('dialog', { name: 'Réglages' })).toHaveCount(0)
    await next(page)
    await expectStop(page, 'Ton plein', '2 / 3')
    await next(page)
    await expectStop(page, 'Tes réglages', '3 / 3')
    await expect(words(page).getByRole('listitem')).toHaveCount(4)
    await expect(words(page).getByRole('button', { name: 'Passer' })).toHaveCount(0)
    await words(page).getByRole('button', { name: 'Plus tard' }).click()
    await expect(words(page)).toHaveCount(0)
    await expect(page.getByRole('dialog', { name: 'Réglages' })).toHaveCount(0)
    await page.reload()
    await noTour(page)
  })

  test('it ends on the settings, which open from there', async ({ page }) => {
    await openWithPosition(page, { tour: true })
    await expectStop(page, 'Ta station de référence', '1 / 3')
    // the keyboard is in the words from the first stop
    await expect(words(page).getByRole('button', { name: 'Suivant' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expectStop(page, 'Ton plein', '2 / 3')
    await page.keyboard.press('Enter')
    await expectStop(page, 'Tes réglages', '3 / 3')
    await words(page).getByRole('button', { name: 'Ouvrir les réglages' }).click()
    await expect(words(page)).toHaveCount(0)
    await expect(page.getByRole('dialog', { name: 'Réglages' })).toBeVisible()
  })

  test('a stop passed stays seen, even when the app closes in the middle of the tour', async ({ page }) => {
    await openWithPosition(page, { tour: true })
    await expectStop(page, 'Ta station de référence', '1 / 3')
    await next(page)
    await expectStop(page, 'Ton plein', '2 / 3')
    await page.reload()
    await expectStop(page, 'Ton plein', '1 / 2')
  })

  test('on a short computer window, the reference far down the list is brought into view', async ({ page }, info) => {
    test.skip(info.project.name === 'phone', 'the layout of a computer')
    await page.setViewportSize({ width: 1366, height: 700 })
    await openWithPosition(page, { tour: true })
    await expect(page.locator('.column')).toHaveAttribute('data-view', 'list')
    await expectStop(page, 'Ta station de référence', '1 / 3')
    await expect(page.locator('.column-list .list-row[data-ref]')).toBeInViewport({ ratio: 0.9 })
    await expect(words(page)).toBeInViewport({ ratio: 1 })
    const light = (await page.locator('.tour-light').boundingBox())!
    expect(light.height).toBeGreaterThan(20)
  })

  test('"Passer" ends the whole tour, the stops still to come included', async ({ page }) => {
    await openWithPosition(page, { tour: true })
    await expectStop(page, 'Ta station de référence', '1 / 3')
    await words(page).getByRole('button', { name: 'Passer' }).click()
    await expect(words(page)).toHaveCount(0)
    // an overview later on does not bring its own stop back
    await page.getByRole('button', { name: /Changer d’endroit/ }).click()
    await page.getByPlaceholder('Ville ou village').fill('bross')
    await page
      .getByRole('dialog', { name: 'Choisir un endroit' })
      .getByRole('button', { name: /^Brossard/ })
      .click()
    await expect(cards(page)).toHaveCount(0)
    await noTour(page)
  })

  test('Escape passes the tour too', async ({ page }) => {
    await openWithPosition(page, { tour: true })
    await expectStop(page, 'Ta station de référence', '1 / 3')
    await page.keyboard.press('Escape')
    await expect(words(page)).toHaveCount(0)
    await page.reload()
    await noTour(page)
  })

  test('in a place chosen by hand: where to start first, the reference once there are cards', async ({
    page,
  }, info) => {
    const wide = info.project.name === 'wide'
    await openAtBrossard(page, { tour: true })
    await expectStop(page, 'Choisis ta station de référence', '1 / 3')
    await expect(words(page)).toContainText(
      wide ? 'dans la liste à gauche, puis « Partir d’ici »' : 'dans la liste ci-dessous',
    )
    await next(page)
    await expectStop(page, 'Ton plein', '2 / 3')
    await next(page)
    await expectStop(page, 'Tes réglages', '3 / 3')
    await next(page)
    await expect(words(page)).toHaveCount(0)
    await startFrom(page, wide, 3)
    await expect(words(page).getByRole('heading', { name: 'Ta station de référence' })).toBeVisible()
    await expect(words(page).locator('.tour-count')).toHaveCount(0) // a stop on its own
    await expect(words(page)).toContainText(
      wide ? 'clique sur le bouton « Ma référence »' : 'touche le bouton « Ma référence »',
    )
    // the card in front is the reference: the light is on that card and its label, not on its last row, which is
    // about another station
    await expect(frontCard(page)).toContainText('Ta référence')
    const card = (await frontCard(page).boundingBox())!
    const label = (await frontCard(page).locator('.card-label').boundingBox())!
    const light = (await page.locator('.tour-light').boundingBox())!
    expect(Math.abs(light.y - (Math.min(card.y, label.y) - 6))).toBeLessThan(3)
    expect(Math.abs(light.y + light.height - (card.y + card.height + 6))).toBeLessThan(3)
    await expect(page).toHaveScreenshot('tour-reference-card.png')
    await next(page)
    await expect(words(page)).toHaveCount(0)
  })

  test('"Revoir la visite" closes what would keep the tour waiting: an open card, the phone\'s list', async ({
    page,
  }, info) => {
    const wide = info.project.name === 'wide'
    await openWithPosition(page)
    await mapAtRest(page) // before the first tap (see mapAtRest)
    // on a phone an open card covers the settings button; the open list does not
    if (wide) await detailsButton(page).click()
    else await openList(page, false)
    await page.getByRole('button', { name: 'Réglages' }).click()
    await page.getByRole('dialog', { name: 'Réglages' }).getByRole('button', { name: 'Revoir la visite' }).click()
    await expectStop(page, 'Ta station de référence', '1 / 3')
    await expect(frontCard(page)).not.toHaveAttribute('data-open')
  })

  test('the settings can show it again', async ({ page }) => {
    await openWithPosition(page)
    await mapAtRest(page) // before the first tap (see mapAtRest)
    await page.getByRole('button', { name: 'Réglages' }).click()
    await page.getByRole('dialog', { name: 'Réglages' }).getByRole('button', { name: 'Revoir la visite' }).click()
    await expect(page.getByRole('dialog', { name: 'Réglages' })).toHaveCount(0)
    await expectStop(page, 'Ta station de référence', '1 / 3')
  })
})

test.describe('À propos', () => {
  test('says who made Jauge, where its code is, where to report a problem, and which version this is', async ({
    page,
  }) => {
    await openWithPosition(page)
    await page.getByRole('button', { name: 'Réglages' }).click()
    const settings = page.getByRole('dialog', { name: 'Réglages' })
    await settings.getByRole('heading', { name: 'À propos' }).scrollIntoViewIfNeeded()
    await expect(settings).toContainText('Conçu et développé par Anthony Gbegan (antoniro) · Studio Letonna')
    await expect(settings.getByRole('link', { name: 'antoniro' })).toHaveAttribute(
      'href',
      'https://github.com/antoniro',
    )
    await expect(settings.getByRole('link', { name: 'Code source sur GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/antoniro/jauge',
    )
    await expect(settings.getByRole('link', { name: 'Signaler un problème' })).toHaveAttribute(
      'href',
      'https://github.com/antoniro/jauge/issues/new?template=probleme.yml&version=test',
    )
    await expect(settings).toContainText('Un prix inexact ? Signale-le à la Régie')
    await expect(settings).toContainText('Version test')
    await expect(page).toHaveScreenshot('about.png')
  })
})

test.describe('a place chosen by hand', () => {
  test(
    'shows an overview: prices, cheapest first, no ranking by savings',
    { tag: ['@smoke', '@both'] },
    async ({ page }, info) => {
      await openAtBrossard(page)
      await expect(page.getByText(/\d+ stations/).first()).toBeVisible()
      await expect(page.getByText('autour de Brossard').first()).toBeVisible()
      await expect(cards(page)).toHaveCount(0)
      await openList(page, info.project.name === 'wide')
      const rows = overviewRows(page)
      const prices = (await rows.evaluateAll((els) => els.slice(0, 8).map((e) => e.getAttribute('aria-label')!))).map(
        (l) => Number(l.match(/([\d,]+) cents/)![1].replace(',', '.')),
      )
      expect(prices).toEqual([...prices].sort((a, b) => a - b))
    },
  )

  test('a banner whose logo we have shows it, shipped with the app or fetched', async ({ page }) => {
    const costcoLogo = page.waitForResponse(/\/assets\/costco-[\w-]+\.svg$/)
    await openAtBrossard(page)
    await openList(page, false)
    const badge = (banner: string) => page.locator(`.list-row .brand-badge[aria-label="${banner}"]`).first()
    // one of the ten largest: its logo came with the app
    await expect(badge('Esso').locator('image')).toHaveAttribute('href', /^data:image\//)
    await expect(badge('Esso').locator('.brand-badge-pump')).toHaveCount(0)
    // a smaller banner: its logo is a file of the app, fetched now that a badge shows it
    await expect(badge('Costco').locator('image')).toHaveAttribute('href', /\/assets\/costco-[\w-]+\.svg$/)
    expect((await costcoLogo).ok()).toBe(true)
    await expect(badge('Costco').locator('.brand-badge-pump')).toHaveCount(0)
  })

  test('a logo that cannot be fetched leaves the pump, not an empty disc', async ({ page }) => {
    await page.route(/\/assets\/costco-[\w-]+\.svg$/, (r) => r.abort())
    await openAtBrossard(page)
    await openList(page, false)
    const costco = page.locator('.list-row .brand-badge[aria-label="Costco"]').first()
    await expect(costco.locator('.brand-badge-pump')).toBeVisible()
    await expect(costco.locator('image')).toHaveCount(0)
  })

  test(
    'the station tapped there becomes the reference and the starting point',
    { tag: ['@smoke', '@both'] },
    async ({ page }, info) => {
      await openAtBrossard(page)
      await startFrom(page, info.project.name === 'wide', 3)
      await expect(frontCard(page)).toContainText('Ta référence')
      await expect(frontCard(page).locator('.card-savings')).toContainText(/Rien de mieux|Bon choix|Il y a mieux/)
      // releasing it goes back to the overview
      await page.getByRole('button', { name: /Ne plus prendre cette station comme référence/ }).click()
      await expect(cards(page)).toHaveCount(0)
      await expect(page.getByText('autour de Brossard').first()).toBeVisible()
    },
  )

  test('is remembered on the next visit', async ({ page }) => {
    await prepare(page)
    await page.goto('/')
    await page.getByRole('button', { name: 'Choisir un endroit' }).click()
    await page.getByPlaceholder('Ville ou village').fill('bross')
    await page.getByRole('button', { name: /Brossard/ }).click()
    await expect(page.getByText('autour de Brossard').first()).toBeVisible()
    await page.reload()
    await expect(page.getByText('autour de Brossard').first()).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(0)
  })

  test('the place chip opens the place search, offering to switch back to the position', async ({ page }) => {
    await openAtBrossard(page)
    await page.getByRole('button', { name: /Changer d’endroit/ }).click()
    const search = page.getByRole('dialog', { name: 'Choisir un endroit' })
    await expect(search.getByPlaceholder('Ville ou village')).toBeVisible()
    await expect(search.getByRole('button', { name: 'Ma position' })).toBeVisible()
  })
})

test.describe('with a position', () => {
  test('ranks by real savings against the closest station', { tag: ['@smoke', '@both'] }, async ({ page }, info) => {
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    await expect(frontCard(page).locator('.card-savings[data-gain]')).toContainText('sur ton plein')
    await expect(frontCard(page).locator('.card-savings b .odometer')).toHaveAttribute('aria-label', /^−\d+,\d\d \$$/)
    const versus = frontCard(page).getByRole('button', { name: /Comparée à ta référence/ })
    await expect(versus).toBeVisible()
    // a row that leads to another station ends with a chevron
    await expect(versus.locator(':scope > svg[aria-hidden]:last-child')).toBeVisible()
    // "Y aller" names where it goes: this card's station, whose badge is in the button
    const best = await frontCard(page).getByRole('heading').innerText()
    const go = frontCard(page).getByRole('link', { name: `Y aller : ${best}` })
    await expect(go).toHaveAccessibleName(/, à environ \d+,\d km$/)
    await expect(go.locator('.brand-badge')).toHaveAttribute('aria-label', best)
    await expect(page.getByText('à moins de 10 km').first()).toBeVisible()
    await openList(page, info.project.name === 'wide')
    await expect(rowAt(page, 1)).toBeVisible()
    await expect(rowAt(page, 1)).toHaveAccessibleName(/^1\. /)
    await expect(page.locator('.list-row-ref')).toHaveText('Référence')
  })

  test('there is always a way back to the best fill-up', async ({ page }) => {
    await openWithPosition(page)
    const best = await frontCard(page).getByRole('heading').innerText()
    await expect(page.getByRole('button', { name: 'Revenir au meilleur plein' })).toHaveCount(0)
    await clickRow(page, false, rowAt(page, 3))
    await expect(frontCard(page)).not.toContainText('Le meilleur plein')
    await page.getByRole('button', { name: 'Revenir au meilleur plein' }).click()
    await expect(frontCard(page).getByRole('heading')).toHaveText(best)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
  })

  test('a card unfolds in place to show why, and folds back', { tag: '@smoke' }, async ({ page }) => {
    await openWithPosition(page)
    await frontCard(page)
      .getByRole('button', { name: /Voir les détails/ })
      .click()
    const card = frontCard(page)
    await expect(card.getByLabel('D’où vient ce montant')).toContainText('Prix')
    await expect(card.getByLabel('D’où vient ce montant')).toContainText('Détour')
    await expect(card.getByRole('img', { name: /Prix des 7 derniers jours/ })).toBeVisible()
    await expect(card.getByText('depuis le 24 nov.')).toBeVisible() // the history is younger than a week
    await expect(card.getByRole('button', { name: 'Ma référence' })).toBeVisible()
    await expect(card.getByRole('button', { name: 'Prix inexact ?' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(detailsButton(page)).toHaveAttribute('aria-expanded', 'false')
  })

  test('on narrow and wide phones the card in front sits in the middle, its neighbours peeking in', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 844 })
    await openWithPosition(page)
    const edges = (card: import('@playwright/test').Locator) =>
      card.evaluate((el) => {
        const { left, right } = el.getBoundingClientRect()
        return { left, right }
      })
    for (const width of [320, 430]) {
      await page.setViewportSize({ width, height: 844 })
      /** how far the card in front is from the middle of the screen */
      const offCentre = async () => {
        const { left, right } = await edges(frontCard(page))
        return Math.abs(left - (width - right))
      }
      // the first card: nothing on its left, the second one peeking in on its right
      await cards(page).nth(0).dispatchEvent('click')
      await expect(cards(page).nth(0)).toHaveAttribute('data-on')
      await expect.poll(offCentre).toBeLessThan(0.1)
      expect((await edges(frontCard(page))).left).toBeGreaterThanOrEqual(16)
      expect((await edges(cards(page).nth(1))).left).toBeLessThan(width - 4)
      // a card in the middle of the row: one neighbour peeking in on each side, by the same amount
      await cards(page).nth(1).dispatchEvent('click')
      await expect(cards(page).nth(1)).toHaveAttribute('data-on')
      await expect.poll(offCentre).toBeLessThan(0.1)
      const front = await edges(frontCard(page))
      const before = (await edges(cards(page).nth(0))).right
      const after = (await edges(cards(page).nth(2))).left
      expect(before).toBeGreaterThan(4)
      expect(before).toBeLessThan(front.left)
      expect(before).toBeCloseTo(width - after, 1)
      // a big phone has room to show a clear slice of each neighbour
      if (width >= 430) expect(before).toBeGreaterThan(36)
      // unfolded, it stays in the middle
      await frontCard(page)
        .getByRole('button', { name: /Voir les détails/ })
        .click()
      await expect(frontCard(page).getByRole('button', { name: 'Ma référence' })).toBeVisible()
      expect(await edges(frontCard(page))).toEqual(front)
      await page.keyboard.press('Escape')
      await expect(detailsButton(page)).toHaveAttribute('aria-expanded', 'false')
    }
  })

  test('a price that has not changed lately still gets its line on the chart', async ({ page }) => {
    await openWithPosition(page)
    // prices that last changed five weeks ago: no change is recorded in the months the chart asks for
    await page.route(`${DATA}stations.json`, (r) =>
      r.fulfill({ contentType: 'application/json', body: stationsUnchangedSince('2026-10-20T14:00:00Z') }),
    )
    await page.route(`${DATA}h/**`, (r) => r.fulfill({ status: 404 }))
    await page.reload()
    await frontCard(page)
      .getByRole('button', { name: /Voir les détails/ })
      .click()
    await expect(frontCard(page).getByText('inchangé depuis 37 jours')).toBeVisible()
    await expect(frontCard(page).locator('.price-chart-line path.step')).toHaveCount(1)
  })

  test('on a phone, tapping the selected row of the list unfolds its card', async ({ page }) => {
    await openWithPosition(page)
    await openList(page, false)
    await rowAt(page, 2).click()
    await openList(page, false)
    await rowAt(page, 2).click()
    await expect(frontCard(page).getByRole('button', { name: 'Ma référence' })).toBeVisible()
    // the list has stepped aside: the unfolded card is never hidden behind it
    await expect(page.getByRole('button', { name: 'Liste', exact: true })).toHaveAttribute('aria-expanded', 'false')
  })

  test('Escape closes one thing at a time', async ({ page }) => {
    await openWithPosition(page)
    await frontCard(page)
      .getByRole('button', { name: /Voir les détails/ })
      .click()
    await frontCard(page).getByRole('button', { name: 'Prix inexact ?' }).click()
    const sheet = page.getByRole('dialog', { name: 'Signaler un prix inexact' })
    await expect(sheet).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
    await expect(detailsButton(page)).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('Escape')
    await expect(detailsButton(page)).toHaveAttribute('aria-expanded', 'false')
  })

  test(
    'turning the screen or resizing the window keeps what was selected',
    { tag: '@both' },
    async ({ page }, info) => {
      await openWithPosition(page)
      const wide = info.project.name === 'wide'
      await clickRow(page, wide, rowAt(page, 3))
      const name = await frontCard(page).getByRole('heading').innerText()
      await expect(frontCard(page)).not.toContainText('Le meilleur plein')
      // a phone turned on its side; a window made narrow enough for the phone's layout, then wide again
      await page.setViewportSize(wide ? { width: 800, height: 860 } : { width: 844, height: 390 })
      await expect(frontCard(page).getByRole('heading')).toHaveText(name)
      if (wide) await page.setViewportSize({ width: 1440, height: 860 })
      await expect(frontCard(page).getByRole('heading')).toHaveText(name)
      await expect(frontCard(page)).not.toContainText('Le meilleur plein')
    },
  )

  test('"Ma référence" makes any station the reference', async ({ page }) => {
    await openWithPosition(page)
    await clickRow(page, false, rowAt(page, 4))
    await frontCard(page)
      .getByRole('button', { name: /Voir les détails/ })
      .click()
    await frontCard(page).getByRole('button', { name: 'Ma référence' }).click()
    await expect(frontCard(page)).toContainText('Ta référence')
    await expect(frontCard(page).locator('.card-savings')).toContainText(/Rien de mieux|Bon choix|Il y a mieux/)
  })

  test(
    'a reference with a better station around points to it, with what it saves',
    { tag: '@smoke' },
    async ({ page }) => {
      await openWithPosition(page)
      const height = () => frontCard(page).evaluate((card) => card.clientHeight)
      const folded = await height()
      await makeReference(page, false, lastRow(page))
      await expect(frontCard(page).locator('.card-savings')).toContainText('Il y a mieux')
      await expect(frontCard(page).getByRole('button', { name: 'Revenir au meilleur plein' })).toBeVisible()
      const better = frontCard(page).getByRole('button', { name: /^Meilleure option : / })
      await expect(better.locator('strong .odometer')).toHaveAttribute('aria-label', /^−\d+,\d\d \$$/)
      await expect(better.locator(':scope > svg[aria-hidden]:last-child')).toBeVisible()
      await expect(better.locator('.price-pill')).toHaveText(/^\d+,\d¢\/L$/)
      // the row is taller than a grey one, yet the card is as tall as the others
      expect(await height()).toBe(folded)
      // a name too long for the row is cut short before it can touch the saving
      const gap = await better.evaluate((row) => {
        const name = row.querySelector('b')!
        const shown = name.textContent
        name.textContent = 'Station-service de la Halte routière du Domaine'
        const between = row.querySelector('strong')!.getBoundingClientRect().left - name.getBoundingClientRect().right
        name.textContent = shown
        return between
      })
      expect(Math.round(gap)).toBe(12)
      // "Y aller" sits under the better station's row but leads to this card's station, and shows its badge
      const reference = await frontCard(page).getByRole('heading').innerText()
      const go = frontCard(page).getByRole('link', { name: `Y aller : ${reference}` })
      await expect(go.locator('.brand-badge')).toHaveAttribute('aria-label', reference)
      await expect(better.locator('.brand-badge')).not.toHaveAttribute('aria-label', reference)
      await better.click()
      await expect(frontCard(page)).toContainText('Le meilleur plein')
    },
  )

  test(
    'a reference beaten by 1 to 49 cents says "Bon choix" and still points to that station',
    { tag: ['@smoke', '@both'] },
    async ({ page }, info) => {
      const wide = info.project.name === 'wide'
      await openWithPosition(page, {
        prices: (stations) => {
          for (const s of stations) if (s.p.R != null) s.p.R = 141.9
          // the second closest station: 0,7 ¢/L cheaper on 50 L minus ~3 ¢ of detour ≈ 32 ¢ saved
          const close = stations.find((s) => s.n === 'Couche-Tard #1194')!
          close.p.R = 141.2
        },
      })
      const folded = await frontCard(page).evaluate((card) => card.clientHeight)
      // go to the reference card (the second card, since the slightly cheaper station ranks first)
      await frontCard(page)
        .getByRole('button', { name: /Comparée à ta référence/ })
        .click()
      await expect(frontCard(page)).toContainText('Ta référence')
      const savings = frontCard(page).locator('.card-savings[data-verdict="close"]')
      await expect(savings.locator('b')).toHaveText('Bon choix')
      await expect(savings.locator('p')).toBeVisible()
      await expect(savings.locator('p')).toHaveText('à quelques sous près')
      // folded card stays the exact same height as every other card
      expect(await frontCard(page).evaluate((card) => card.clientHeight)).toBe(folded)
      // check that the headline fits beside the price pill at the default width and the narrowest width for this layout
      const fits = async () => {
        const box = await frontCard(page)
          .locator('.card-figures')
          .evaluate((el) => {
            const title = el.querySelector('.card-savings b')!.getBoundingClientRect()
            const words = el.querySelector('.card-savings p')!.getBoundingClientRect()
            const price = el.querySelector('.card-price')!.getBoundingClientRect()
            const wordsEl = el.querySelector('.card-savings p')!
            return {
              titleRight: title.right,
              wordsLeft: words.left,
              wordsRight: words.right,
              priceLeft: price.left,
              wordsHeight: words.height,
              clipped: wordsEl.scrollWidth > wordsEl.clientWidth + 1,
            }
          })
        expect(box.titleRight).toBeLessThanOrEqual(box.wordsLeft)
        expect(box.wordsRight).toBeLessThanOrEqual(box.priceLeft)
        expect(box.clipped).toBe(false)
      }
      await fits()
      await page.setViewportSize(wide ? { width: 1200, height: 860 } : { width: 320, height: 668 })
      await fits()
      // the row below shows that slightly cheaper station with its amount, and tapping it goes to it
      const row = frontCard(page).getByRole('button', { name: /^Meilleure option : / })
      await expect(row.locator('strong .odometer')).toHaveAttribute('aria-label', /^−0,\d\d \$$/)
      await expect(row.locator(':scope > svg[aria-hidden]:last-child')).toBeVisible()
      await row.click()
      await expect(frontCard(page)).toContainText('Le meilleur plein')
    },
  )

  test('a reference with nothing cheaper at all says "Rien de mieux"', async ({ page }) => {
    await openWithPosition(page, {
      prices: (stations) => {
        for (const s of stations) if (s.p.R != null) s.p.R = 141.9
      },
    })
    await expect(frontCard(page)).toContainText('Ta référence')
    await expect(frontCard(page).locator('.card-savings[data-verdict="none"] b')).toHaveText('Rien de mieux')
    await expect(frontCard(page).locator('.compare-row.better')).toHaveCount(0)
  })

  test('a station closer than the reference shows the driving it saves, and one-way halves it', async ({ page }) => {
    await openWithPosition(page)
    // the last of the list becomes the reference: dear, and 6,8 km away
    await makeReference(page, false, lastRow(page))
    // the third is 3,7 km away: 3,1 km less each way
    await clickRow(page, false, rowAt(page, 3))
    await frontCard(page)
      .getByRole('button', { name: /Voir les détails/ })
      .click()
    const why = frontCard(page).getByLabel('D’où vient ce montant')
    await expect(why.locator('p').first()).toHaveText('Prix135,9 contre 165,9−15,00 $')
    await expect(why.locator('p').last()).toHaveText('Moins de route≈ 6,2 km de moins, aller-retour−0,83 $')
    // how the detour was counted stands out
    await expect(why.locator('p').last().locator('b')).toHaveText('aller-retour')
    // the two lines add up to the card's amount
    await expect(frontCard(page).locator('.card-savings b .odometer')).toHaveAttribute('aria-label', '−15,83 $')
    // fold the card so the top bar is reachable on a phone, then switch to one-way detour
    await page.keyboard.press('Escape')
    await expect(detailsButton(page)).toHaveAttribute('aria-expanded', 'false')
    await page.getByRole('button', { name: 'Réglages' }).click()
    const settings = page.getByRole('dialog', { name: 'Réglages' })
    await expect(settings.getByRole('radio', { name: 'Aller-retour' })).toBeChecked()
    await settings.getByRole('radio', { name: 'Aller simple' }).click()
    await page.keyboard.press('Escape')
    await expect(settings).toBeHidden()
    await frontCard(page)
      .getByRole('button', { name: /Voir les détails/ })
      .click()
    await expect(why.locator('p').last()).toHaveText('Moins de route≈ 3,1 km de moins, aller simple−0,41 $')
    await expect(why.locator('p').last().locator('b')).toHaveText('aller simple')
    await expect(frontCard(page).locator('.card-savings b .odometer')).toHaveAttribute('aria-label', '−15,41 $')
  })

  test('a reference past the radius brings in the stations on the way to it, and the count stays true', async ({
    page,
  }) => {
    await openWithPosition(page)
    await page.getByRole('button', { name: 'Réglages' }).click()
    await page.getByRole('dialog', { name: 'Réglages' }).getByRole('radio', { name: '5 km', exact: true }).click()
    await page.keyboard.press('Escape')
    const count = page.locator('.list-count p, .column-count').first()
    await expect(count).toHaveText(/à moins de 5 km$/)
    // the last of the list becomes the reference: the 5 km around it are compared too
    await makeReference(page, false, lastRow(page))
    await expect(count).not.toHaveText(/à moins de 5 km$/)
    const [, n, reach] = /^(\d+) stations à moins de (\d+) km$/.exec(
      (await count.textContent())!.replace(/\s+/g, ' ').trim(),
    )!
    expect(Number(reach)).toBeGreaterThan(5)
    // what the line says is what is listed: that many rows, none farther
    await openList(page, false)
    const rows = page.locator('.station-list .list-row')
    await expect(rows).toHaveCount(Number(n))
    const km = (await rows.locator('.list-row-main small').allInnerTexts())
      .map((text) => /≈ ([\d,]+) km/.exec(text)?.[1])
      .filter(Boolean)
      .map((n) => Number(n!.replace(',', '.')))
    expect(Math.max(...km)).toBeGreaterThan(5)
    expect(Math.max(...km)).toBeLessThanOrEqual(Number(reach))
  })

  test('distances and savings follow the person as they drive, and the reference they picked stays', async ({
    page,
  }) => {
    await openWithPosition(page)
    await makeReference(page, false, lastRow(page))
    const reference = await frontCard(page).getByRole('heading').innerText()
    const go = frontCard(page).locator('.go-button small')
    const before = await go.innerText()
    // three kilometres north
    await page.context().setGeolocation({ latitude: 45.4844, longitude: -73.4645 })
    await expect(go).not.toHaveText(before)
    await expect(frontCard(page)).toContainText('Ta référence')
    await expect(frontCard(page).getByRole('heading')).toHaveText(reference)
  })

  test('a position taken back while it is followed is no longer used, and the place search opens', async ({ page }) => {
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    await page.context().clearPermissions()
    await expect(page.getByRole('dialog', { name: 'Choisir un endroit' })).toBeVisible()
    await expect(cards(page)).toHaveCount(0)
  })

  test('a position taken back, then asked for before the app noticed, is no longer used either', async ({ page }) => {
    // a browser that has not told the app yet that the permission was taken back
    await page.addInitScript(`{
      const watch = navigator.geolocation.watchPosition.bind(navigator.geolocation)
      navigator.geolocation.watchPosition = (moved, _refused, options) => watch(moved, () => {}, options)
    }`)
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    await page.context().clearPermissions()
    await page.getByRole('button', { name: /Tu regardes autour de/ }).click()
    const search = page.getByRole('dialog', { name: 'Choisir un endroit' })
    await search.getByRole('button', { name: /Ma position/ }).click()
    await expect(page.getByText(/Position refusée/)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(search).toHaveCount(0)
    await expect(cards(page)).toHaveCount(0)
  })

  test('a reference released with its × keeps its card in front, even from beyond the radius', async ({ page }) => {
    await openWithPosition(page)
    await page.getByRole('button', { name: 'Réglages' }).click()
    await page.getByRole('dialog', { name: 'Réglages' }).getByRole('radio', { name: '5 km', exact: true }).click()
    await page.keyboard.press('Escape')
    // a first reference widens what is compared past 5 km
    await makeReference(page, false, lastRow(page))
    // then a station more than 5 km away, low in the list, becomes the reference
    const beyond = page.locator('.station-list .list-row').filter({ hasText: /≈ ([5-9]|\d\d),\d km|≈ \d\d km/ })
    await makeReference(page, false, beyond.last())
    const released = await frontCard(page).getByRole('heading').innerText()
    await frontCard(page).getByRole('button', { name: 'Ne plus prendre cette station comme référence' }).click()
    await expect(frontCard(page)).not.toContainText('Ta référence')
    await expect(frontCard(page).getByRole('heading')).toHaveText(released)
    await expect(frontCard(page).getByRole('button', { name: /Comparée à ta référence/ })).toBeVisible()
  })

  test('the price report sheet names the station and its price', async ({ page }) => {
    await openWithPosition(page)
    const name = await frontCard(page).getByRole('heading').innerText()
    await frontCard(page)
      .getByRole('button', { name: /Voir les détails/ })
      .click()
    await frontCard(page).getByRole('button', { name: 'Prix inexact ?' }).click()
    const sheet = page.getByRole('dialog', { name: 'Signaler un prix inexact' })
    await expect(sheet).toContainText(name)
    await expect(sheet.getByRole('link', { name: 'Signaler à la Régie' })).toHaveAttribute(
      'href',
      /regieessencequebec\.ca/,
    )
  })

  test('the price report closes when new prices take the price of its station away', async ({ page }) => {
    await openWithPosition(page)
    const name = (await frontCard(page).getByRole('heading').textContent())!
    await frontCard(page)
      .getByRole('button', { name: /Voir les détails/ })
      .click()
    await frontCard(page).getByRole('button', { name: 'Prix inexact ?' }).click()
    const sheet = page.getByRole('dialog', { name: 'Signaler un prix inexact' })
    await expect(sheet).toContainText(name)
    // new prices, without regular at that station (and any other of the same name), asked for as the app comes back
    // in view
    const later = JSON.parse(stationsAsOf('2026-11-26T21:25:00Z'))
    for (const s of later.stations) if (s.b === name || s.n === name) delete s.p.R
    await page.route(`${DATA}stations.json`, (r) => r.fulfill({ json: later }))
    const asked = page.waitForRequest(`${DATA}stations.json`)
    await page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    await asked
    await expect(sheet).toHaveCount(0)
  })
})

test.describe('the fuel', () => {
  test('switching it puts the best fill-up for that fuel in front', { tag: '@smoke' }, async ({ page }) => {
    await openWithPosition(page)
    await clickRow(page, false, rowAt(page, 3))
    await expect(frontCard(page)).not.toContainText('Le meilleur plein')
    await fuel(page, 'Diesel')
    const first = await page.locator('.list-row').first().getAttribute('aria-label')
    const name = await frontCard(page).getByRole('heading').innerText()
    expect(first).toContain(`1. ${name},`)
    await expect(page.getByRole('button', { name: 'Revenir au meilleur plein' })).toHaveCount(0)
  })

  test('a station that would cost more shows a plus, in red', async ({ page }) => {
    await openWithPosition(page)
    // a small fill-up: the detour soon costs more than the price saves
    await litres(page, 'moins', 8)
    await expectFillUp(page, 'Régulier', 10)
    await clickRow(page, false, page.locator('.list-row:has(.list-row-savings[data-neg])').first())
    await expect(frontCard(page).locator('.card-savings[data-neg]')).toContainText('sur ton plein')
    await expectCardLitres(page, 10)
    await expect(frontCard(page).locator('.card-savings b .odometer')).toHaveAttribute('aria-label', /^\+\d+,\d\d \$$/)
  })
})

test.describe('the fill-up, at the top of the screen', () => {
  /** A finger on the middle of something, whatever lies over it. */
  const tapOn = async (page: Page, target: import('@playwright/test').Locator) => {
    const box = (await target.boundingBox())!
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
  }

  test('one button says the fuel and the litres and opens a menu with both', async ({ page }) => {
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    await expectFillUp(page, 'Régulier', 50)
    await expect(fillMenu(page)).toBeHidden()
    await fillButton(page).click()
    await expect(fillMenu(page)).toBeVisible()
    await expect(fillButton(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(fillMenu(page).getByRole('radio', { name: 'Régulier' })).toBeChecked()
    await expect(fillMenu(page).getByLabel('50 litres')).toBeVisible()
  })

  test('nothing in the menu closes it; Escape, the button or a tap elsewhere does', async ({ page }) => {
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    await fillButton(page).tap()
    await fillMenu(page).getByRole('radio', { name: 'Super' }).tap()
    // down to the fewest litres: the − is switched off and the menu is still there
    for (let i = 0; i < 8; i++) await fillMenu(page).getByRole('button', { name: '5 litres de moins' }).tap()
    await expect(fillMenu(page).getByRole('button', { name: '5 litres de moins' })).toBeDisabled()
    await expect(fillMenu(page)).toBeVisible()
    // Escape closes the menu and gives the keyboard back to the button
    await page.keyboard.press('Escape')
    await expect(fillMenu(page)).toBeHidden()
    await expect(fillButton(page)).toBeFocused()
    await expectFillUp(page, 'Super', 10)
    // the button closes what it opened
    await fillButton(page).tap()
    await expect(fillMenu(page)).toBeVisible()
    await tapOn(page, fillButton(page))
    await expect(fillMenu(page)).toBeHidden()
  })

  test('a tap outside the menu closes it and presses nothing else', async ({ page }) => {
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    const unfold = frontCard(page).getByRole('button', { name: /Voir les détails/ })
    await fillButton(page).tap()
    await expect(fillMenu(page)).toBeVisible()
    // on the card: the menu closes, the card stays folded
    await tapOn(page, unfold)
    await expect(fillMenu(page)).toBeHidden()
    await page.waitForTimeout(150)
    await expect(unfold).toHaveAttribute('aria-expanded', 'false')
    // on the settings button: the settings stay closed
    await fillButton(page).tap()
    await expect(fillMenu(page)).toBeVisible()
    await tapOn(page, page.getByRole('button', { name: 'Réglages' }))
    await expect(fillMenu(page)).toBeHidden()
    await page.waitForTimeout(150)
    await expect(page.getByRole('dialog', { name: 'Réglages' })).toBeHidden()
    // the next tap is a tap like any other
    await tapOn(page, unfold)
    await expect(frontCard(page).getByRole('button', { name: /Replier/ })).toBeVisible()
  })

  test('Escape closes the menu alone: the list open under it stays open', async ({ page }) => {
    await openWithPosition(page)
    await openList(page, false)
    const list = page.getByRole('button', { name: 'Carte', exact: true })
    await expect(list).toHaveAttribute('aria-expanded', 'true')
    await fillButton(page).tap()
    await expect(fillMenu(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(fillMenu(page)).toBeHidden()
    await expect(list).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Liste', exact: true })).toHaveAttribute('aria-expanded', 'false')
  })

  test(
    'the fuel and the litres changed there change the card and the settings',
    { tag: '@smoke' },
    async ({ page }) => {
      await openWithPosition(page)
      await expect(frontCard(page)).toContainText('Le meilleur plein')
      await expectCardLitres(page, 50)
      const price = await frontCard(page).locator('.card-price .odometer').getAttribute('aria-label')
      const amount = await frontCard(page).locator('.card-savings b .odometer').getAttribute('aria-label')
      // the menu stays open while both change, and the card behind it follows
      await fillButton(page).click()
      for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '5 litres de plus' }).click()
      await expectCardLitres(page, 65)
      await expect(frontCard(page).locator('.card-savings b .odometer')).not.toHaveAttribute('aria-label', amount!)
      await page.getByRole('radio', { name: 'Diesel' }).click()
      await expect(frontCard(page).locator('.card-price .odometer')).not.toHaveAttribute('aria-label', price!)
      await expect(fillMenu(page)).toBeVisible()
      await page.keyboard.press('Escape')
      await expectFillUp(page, 'Diesel', 65)
      await page.getByRole('button', { name: 'Réglages' }).click()
      const settings = page.getByRole('dialog', { name: 'Réglages' })
      await expect(settings.getByRole('radio', { name: 'Diesel' })).toBeChecked()
      await expect(settings.getByLabel('65 litres')).toBeVisible()
    },
  )

  test('the fuel and the litres changed in the settings show at the top and on the card', async ({ page }) => {
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    const price = await frontCard(page).locator('.card-price .odometer').getAttribute('aria-label')
    await page.getByRole('button', { name: 'Réglages' }).click()
    const settings = page.getByRole('dialog', { name: 'Réglages' })
    await expect(settings.getByRole('radio', { name: 'Régulier' })).toBeChecked()
    await settings.getByRole('radio', { name: 'Super' }).click()
    for (let i = 0; i < 2; i++) await settings.getByRole('button', { name: '5 litres de moins' }).click()
    await expect(settings.getByLabel('40 litres')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(settings).toBeHidden()
    await expectFillUp(page, 'Super', 40)
    await expect(frontCard(page).locator('.card-price .odometer')).not.toHaveAttribute('aria-label', price!)
    await expectCardLitres(page, 40)
    // and both are remembered
    await page.reload()
    await expectFillUp(page, 'Super', 40)
  })

  test(
    'on a wide screen the menu and the settings never hang one over the other',
    { tag: '@wide' },
    async ({ page }) => {
      await openWithPosition(page)
      await expect(frontCard(page)).toContainText('Le meilleur plein')
      const settings = page.getByRole('dialog', { name: 'Réglages' })
      // the settings open: the fill-up's menu opening closes them
      await page.getByRole('button', { name: 'Réglages' }).click()
      await expect(settings).toBeVisible()
      await fillButton(page).click()
      await expect(fillMenu(page)).toBeVisible()
      await expect(settings).toHaveCount(0)
      // the menu open: the click on the settings button closes it and does nothing more; the next one opens them
      await page.getByRole('button', { name: 'Réglages' }).click({ force: true })
      await expect(fillMenu(page)).toBeHidden()
      await expect(settings).toHaveCount(0)
      await page.getByRole('button', { name: 'Réglages' }).click()
      await expect(settings).toBeVisible()
      await expect(fillMenu(page)).toBeHidden()
    },
  )
})

test.describe('the map', () => {
  test('tapping a price sign brings that station forward', async ({ page }) => {
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    const sign = page.locator('.price-sign:not(.quiet):not(.on):not(.best):not(.ref)').first()
    const price = await sign.innerText()
    await sign.dispatchEvent('click')
    await expect(frontCard(page).locator('.card-price .odometer')).toHaveAttribute('aria-label', price)
    await expect(frontCard(page)).not.toContainText('Le meilleur plein')
  })

  test(
    '"Chercher ici" appears once the starting point is out of view, and opens an overview there',
    { tag: ['@smoke', '@both'] },
    async ({ page }) => {
      await openWithPosition(page)
      await expect(frontCard(page)).toContainText('Le meilleur plein')
      const here = page.getByRole('button', { name: /Chercher les stations autour de/ })
      await expect(here).toHaveCount(0)
      await awayFromStart(page)
      await here.click()
      await expect(cards(page)).toHaveCount(0)
      await expect(page.getByText(/autour de/).first()).toBeVisible()
    },
  )

  test(
    'stays where the person moved it on new prices, driving, fuel, litres or settings, until a station is selected',
    { tag: '@smoke' },
    async ({ page }) => {
      await openWithPosition(page)
      await expect(frontCard(page)).toContainText('Le meilleur plein')
      const best = await frontCard(page).getByRole('heading').innerText()
      const here = page.getByRole('button', { name: /Chercher les stations autour de/ })
      await awayFromStart(page)
      await expect(here).toBeVisible()
      const dot = page.locator('.position-dot')
      const before = await dot.boundingBox()
      // 1. new prices make another station the best fill-up: the card updates, the map stays put
      const later = JSON.parse(stationsAsOf('2026-11-26T21:25:00Z'))
      for (const s of later.stations) if (/Moise-Vincent/.test(s.a)) s.p.R += 10
      await page.route(`${DATA}stations.json`, (r) => r.fulfill({ json: later }))
      const asked = page.waitForRequest(`${DATA}stations.json`)
      await page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
      await asked
      await expect(frontCard(page).getByRole('heading')).not.toHaveText(best)
      await expect(here).toBeVisible()
      expect(await dot.boundingBox()).toEqual(before)
      // 2. litres, fuel and radius change what is in front: the map stays put
      await litres(page, 'moins', 5)
      await expectFillUp(page, 'Régulier', 25)
      const closer = await frontCard(page).locator('.card-price .odometer').getAttribute('aria-label')
      await fuel(page, 'Diesel')
      await expect(frontCard(page).locator('.card-price .odometer')).not.toHaveAttribute('aria-label', closer!)
      await page.getByRole('button', { name: 'Réglages' }).click()
      const settings = page.getByRole('dialog', { name: 'Réglages' })
      await settings.getByRole('radio', { name: '5 km', exact: true }).click()
      await page.keyboard.press('Escape')
      await expect(settings).toBeHidden()
      await expect(page.getByText(/à moins de 5 km/).first()).toBeVisible()
      await page.waitForTimeout(300)
      await expect(here).toBeVisible()
      expect(await dot.boundingBox()).toEqual(before)
      // 3. driving on updates distances without jumping the map back
      const go = frontCard(page).locator('.go-button small')
      const distance = await go.innerText()
      await page.context().setGeolocation({ latitude: 45.4844, longitude: -73.4645 })
      await expect(go).not.toHaveText(distance)
      await page.waitForTimeout(300)
      await expect(here).toBeVisible()
      // 4. selecting a station brings it, and the starting point, back into view
      await openList(page, false)
      await page.locator('.station-list .list-row:not([data-on])').first().click()
      await expect(here).toHaveCount(0)
    },
  )

  test('stays where the person moved it while it was still loading', async ({ page }) => {
    // a slow phone: the prices are ranked well before the map has loaded and put its camera on the person; here the
    // map loads once the person has moved it. Meanwhile the stations wait for the map, out of sight
    const style = hold()
    await openWithPosition(page, { styleUntil: style.until })
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    await expect(frontCard(page), 'the cards wait for the map').toBeHidden()
    await expect(page.getByRole('button', { name: 'Liste', exact: true }), 'and so does the list').toBeHidden()
    const dot = page.locator('.position-dot')
    await expect(dot, 'the map has not loaded yet').toHaveCount(0)
    const { width } = page.viewportSize()!
    const from = { x: width - 30, y: 300 }
    const bare = await page
      .locator('.station-map')
      .evaluate(
        (map, { x, y }) => map.ownerDocument.elementFromPoint(x, y)?.classList.contains('maplibregl-canvas'),
        from,
      )
    expect(bare, 'the drag starts on bare map').toBe(true)
    // pulled far to the left: the person, in the south of the province, goes off the screen
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(30, 320, { steps: 3 })
    await page.mouse.up()
    await expect(dot, 'still loading after the drag').toHaveCount(0)
    style.letGo()
    await mapAtRest(page)
    // the map is there: so are the stations
    await expect(frontCard(page)).toBeVisible()
    // the map stayed where they put it: not on the person, and the button back to them says so
    await expect(dot).not.toBeInViewport()
    const recentre = page.getByRole('button', { name: 'Recentrer la carte sur ma position' })
    await expect(recentre).not.toHaveAttribute('data-centred')
    // asked, it does go to them
    await recentre.click()
    await expect(recentre).toHaveAttribute('data-centred')
    await expect(dot).toBeInViewport()
  })

  test(
    'showing a station, the map keeps in view the reference its card is compared with',
    { tag: '@both' },
    async ({ page }, info) => {
      const wide = info.project.name === 'wide'
      await openWithPosition(page)
      // a reference far from the person, then the best fill-up, whose card says "vs" that reference
      await makeReference(page, wide, lastRow(page))
      await clickRow(page, wide, rowAt(page, 1))
      await expect(frontCard(page).getByRole('button', { name: /^Comparée à ta référence/ })).toBeVisible()
      await mapAtRest(page)
      // the reference's whole sign is in the part of the map left clear: under the controls, above the cards, beside
      // the column
      const sign = (await page.locator('.price-sign.ref > span').boundingBox())!
      const controls = (await page.locator(wide ? '.wide-controls' : '.top-controls').boundingBox())!
      const { width, height } = page.viewportSize()!
      const left = wide ? await page.locator('.column').evaluate((column) => column.getBoundingClientRect().right) : 0
      const bottom = wide ? height : (await frontCard(page).boundingBox())!.y
      expect(sign.y).toBeGreaterThanOrEqual(controls.y + controls.height)
      expect(sign.y + sign.height).toBeLessThanOrEqual(bottom)
      expect(sign.x).toBeGreaterThanOrEqual(left)
      expect(sign.x + sign.width).toBeLessThanOrEqual(width)
    },
  )

  test('shows a station again when its sign or its card is tapped, even if it was already in front', async ({
    page,
  }) => {
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    const here = page.getByRole('button', { name: /Chercher les stations autour de/ })
    // pan away, then tap the best sign: the map shows it and the person again
    await awayFromStart(page)
    await expect(here).toBeVisible()
    const front = await frontCard(page).innerText()
    await page.locator('.price-sign.best').dispatchEvent('click')
    await expect(here).toHaveCount(0)
    await expect(page.locator('.position-dot')).toBeInViewport()
    await expect(page.locator('.price-sign.best')).toBeInViewport()
    expect(await frontCard(page).innerText()).toBe(front)
    // pan away, then tap the card already in front: the same
    await awayFromStart(page)
    await expect(here).toBeVisible()
    await frontCard(page).locator('.card-figures').click()
    await expect(here).toHaveCount(0)
    await expect(page.locator('.position-dot')).toBeInViewport()
    expect(await frontCard(page).innerText()).toBe(front)
  })

  test(
    'on a wide screen, stays still when something opens or closes: only selecting a station moves it',
    { tag: '@wide' },
    async ({ page }) => {
      await openWithPosition(page)
      await expect(frontCard(page)).toContainText('Le meilleur plein')
      await mapAtRest(page)
      const dot = page.locator('.position-dot')
      const framed = await dot.boundingBox()
      const still = async (what: string) => {
        await page.waitForTimeout(200)
        expect(await dot.boundingBox(), what).toEqual(framed)
      }
      // popovers (settings, fill-up menu, place search)
      await page.getByRole('button', { name: 'Réglages' }).click()
      await expect(page.getByRole('dialog', { name: 'Réglages' })).toBeVisible()
      await page.keyboard.press('Escape')
      await fillButton(page).click()
      await expect(fillMenu(page)).toBeVisible()
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: /Tu regardes autour de/ }).click()
      await expect(page.getByRole('dialog', { name: 'Choisir un endroit' })).toBeVisible()
      await page.keyboard.press('Escape')
      await still('after popovers')
      // card details + report popover
      await detailsButton(page).click()
      await expect(frontCard(page).getByRole('button', { name: 'Ma référence' })).toBeVisible()
      await frontCard(page).getByRole('button', { name: 'Prix inexact ?' }).click()
      await expect(page.getByRole('dialog', { name: 'Signaler un prix inexact' })).toBeVisible()
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      await expect(detailsButton(page)).toHaveAttribute('aria-expanded', 'false')
      await still('after details and report')
      // switching between list and cards
      await showAs(page, 'Liste')
      await showAs(page, 'Fiches')
      await still('after view switch')
      // selecting another station is what moves it
      await cards(page).nth(2).click()
      await expect(cards(page).nth(2)).toHaveAttribute('data-on')
      await expect.poll(() => dot.boundingBox()).not.toEqual(framed)
    },
  )

  // where each solid sign points, remembered on the sign itself, then how far each has moved since
  const solidSigns = (page: Page) => page.locator('.price-sign:not(.quiet)')
  const rememberSigns = (page: Page) =>
    solidSigns(page).evaluateAll((signs) => {
      for (const sign of signs) {
        const box = sign.getBoundingClientRect()
        sign.dataset.was = `${box.left + box.width / 2},${box.bottom}`
      }
    })
  const signMoves = (page: Page) =>
    solidSigns(page).evaluateAll((signs) =>
      signs
        .filter((sign) => sign.dataset.was)
        .map((sign) => {
          const box = sign.getBoundingClientRect()
          const [x, y] = sign.dataset.was!.split(',').map(Number)
          return { from: { x, y }, to: { x: box.left + box.width / 2, y: box.bottom } }
        }),
    )

  test('releasing the starting point zooms out where the person is looking, without moving across', async ({
    page,
  }) => {
    const { width } = page.viewportSize()!
    await openAtBrossard(page)
    await startFrom(page, false, 0)
    await expect(frontCard(page)).toContainText('Ta référence')
    // the map is on the starting point: its sign points at the middle of what the map shows
    await mapAtRest(page)
    const start = (await page.locator('.price-sign.ref').boundingBox())!
    const middle = { x: start.x + start.width / 2, y: start.y + start.height }
    // closer in, twice, around a spot away from that middle
    for (let i = 0; i < 2; i++) {
      await page.mouse.dblclick(width - 70, 240)
      await mapAtRest(page)
    }
    await rememberSigns(page)
    await page.getByRole('button', { name: 'Ne plus prendre cette station comme référence' }).click()
    await expect(cards(page)).toHaveCount(0)
    await mapAtRest(page)
    const signs = (await signMoves(page)).sort((a, b) => a.from.x - b.from.x)
    expect(signs.length).toBeGreaterThan(1)
    // two signs give how much the map zoomed out, and the one spot that did not move
    const [a, b] = [signs[0], signs[signs.length - 1]]
    const apart = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y)
    const scale = apart(a.to, b.to) / apart(a.from, b.from)
    expect(scale).toBeLessThan(0.7)
    const still = {
      x: (a.to.x - scale * a.from.x) / (1 - scale),
      y: (a.to.y - scale * a.from.y) / (1 - scale),
    }
    expect(Math.abs(still.x - middle.x)).toBeLessThan(6)
    expect(Math.abs(still.y - middle.y)).toBeLessThan(6)
  })

  test('releasing a reference picked around a position leaves the map where it is', async ({ page }) => {
    const { width } = page.viewportSize()!
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    await makeReference(page, false, lastRow(page))
    await dragMap(page, { x: width - 30, y: 200 }, { x: width - 130, y: 230 })
    await rememberSigns(page)
    await page.getByRole('button', { name: 'Ne plus prendre cette station comme référence' }).click()
    await expect(frontCard(page)).not.toContainText('Ta référence')
    await page.waitForTimeout(300)
    const signs = await signMoves(page)
    expect(signs.length).toBeGreaterThan(1)
    for (const { from, to } of signs) expect(to).toEqual(from)
  })

  test('"Ma position" chosen again shows the person again, even after they drove on', async ({ page }) => {
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    const here = page.getByRole('button', { name: /Chercher les stations autour de/ })
    const go = frontCard(page).locator('.go-button small')
    const before = await go.innerText()
    // drive north, then pan away so "Chercher ici" appears
    await page.context().setGeolocation({ latitude: 45.4844, longitude: -73.4645 })
    await expect(go).not.toHaveText(before)
    await awayFromStart(page)
    await expect(here).toBeVisible()
    // choosing "Ma position" again recentres on the person
    await page.getByRole('button', { name: /Tu regardes autour de/ }).click()
    await page
      .getByRole('dialog', { name: 'Choisir un endroit' })
      .getByRole('button', { name: /Ma position/ })
      .click()
    await expect(here).toHaveCount(0)
    await expect(page.locator('.position-dot')).toBeInViewport()
  })

  test('a round button brings the map back to the person, and changes nothing else', async ({ page }) => {
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    const recentre = page.getByRole('button', { name: 'Recentrer la carte sur ma position' })
    const here = page.getByRole('button', { name: /Chercher les stations autour de/ })
    // another station in front: it must stay there
    await clickRow(page, false, page.locator('.station-list .list-row:not([data-on])').nth(1))
    await expect(frontCard(page)).not.toContainText('Le meilleur plein')
    const card = await frontCard(page).textContent()
    await expect(recentre).toHaveAttribute('data-centred')
    await awayFromStart(page)
    await expect(here).toBeVisible()
    await expect(recentre).not.toHaveAttribute('data-centred')
    await recentre.click()
    await expect(recentre).toHaveAttribute('data-centred')
    await expect(here).toHaveCount(0)
    await expect(page.locator('.position-dot')).toBeInViewport()
    expect(await frontCard(page).textContent()).toBe(card)
    await expect(page.getByRole('button', { name: /Tu regardes autour de : Ma position/ })).toBeVisible()
  })

  test('the button back to the person is only there when the map has a position', async ({ page }) => {
    await openAtBrossard(page)
    await expect(page.getByText(/autour de/).first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Recentrer la carte sur ma position' })).toHaveCount(0)
  })

  test('a screen made bigger shows what that view shows, as if the map had just been put there', async ({ page }) => {
    await prepare(page)
    await page.goto('/')
    await page.getByRole('button', { name: 'Choisir un endroit' }).click()
    await page.getByPlaceholder('Ville ou village').fill('laval')
    await page
      .getByRole('dialog', { name: 'Choisir un endroit' })
      .getByRole('button', { name: /^Laval/ })
      .first()
      .click()
    await mapAtRest(page)
    const map = page.locator('.station-map')
    await expect(map).toHaveAttribute('data-band', 'near')
    // The same view on a bigger screen (a phone turned, or split with another app) holds 62 stations: more than
    // the 55 a view put there shows every price for, fewer than the 70 that turn price tags into town bubbles
    // while the person moves the map. A screen that changes size is not the person moving the map.
    await page.setViewportSize({ width: 550, height: 1000 })
    await mapAtRest(page)
    await expect(map).toHaveAttribute('data-band', 'area')
  })

  /** How the map moved since `rememberSigns`: how much closer it is, and where a spot of the screen went. */
  const mapMove = async (page: Page) => {
    const signs = (await signMoves(page)).sort((a, b) => a.from.x - b.from.x)
    const [a, b] = [signs[0], signs[signs.length - 1]]
    const apart = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y)
    const scale = apart(a.to, b.to) / apart(a.from, b.from)
    return {
      scale,
      now: (spot: { x: number; y: number }) => ({
        x: a.to.x + scale * (spot.x - a.from.x),
        y: a.to.y + scale * (spot.y - a.from.y),
      }),
    }
  }
  /** A bubble nothing covers: its name, its price, and its middle on screen. */
  const bubbleInTheClear = (page: Page, kind: 'town' | 'region') =>
    page.locator(`.area-bubble.${kind}:not(.mini)`).evaluateAll((bubbles) => {
      for (const bubble of bubbles) {
        const box = bubble.getBoundingClientRect()
        const [x, y] = [box.left + box.width / 2, box.top + box.height / 2]
        const corners = [
          [box.left + 2, box.top + 2],
          [box.right - 2, box.bottom - 2],
        ]
        if (corners.every(([cx, cy]) => bubble.contains(bubble.ownerDocument.elementFromPoint(cx, cy)))) {
          return {
            name: bubble.querySelector('small')!.textContent,
            price: bubble.querySelector('b')!.textContent,
            x,
            y,
          }
        }
      }
      throw new Error('every bubble is covered')
    })

  test(
    'zooming out shows town bubbles then region bubbles, keeps only key signs, and tapping a region steps in',
    { tag: '@wide' },
    async ({ page }) => {
      await openWithPosition(page)
      await expect(frontCard(page)).toContainText('Le meilleur plein')
      const map = page.locator('.station-map')
      const plain = page.locator('.price-sign:not(.quiet):not(.best):not(.ref):not(.on)')
      await expect(map).toHaveAttribute('data-band', 'near')
      await expect(plain.and(page.locator(':not(.mini)')).first()).toBeVisible()
      await page.mouse.move(900, 300)
      const zoomOutTo = async (band: string) => {
        for (let i = 0; i < 20 && (await map.getAttribute('data-band')) !== band; i++) {
          await page.mouse.wheel(0, 800)
          await page.waitForTimeout(60)
        }
        await expect(map).toHaveAttribute('data-band', band)
      }
      // area band: towns appear; further out in area band, plain signs go while best and ref stay clear of each other
      await zoomOutTo('area')
      const towns = page.locator('.area-bubble.town:not(.mini)')
      await expect(towns.first()).toBeVisible()
      await expect(
        page.locator('.area-bubble.town small', { hasText: /^(Montréal|Longueuil|Brossard|Laval)$/ }).first(),
      ).toBeAttached()
      await expect(page.locator('.area-bubble.region').first()).toBeHidden()
      for (let i = 0; i < 4 && (await plain.and(page.locator(':not(.gone)')).count()) > 0; i++) {
        await page.mouse.wheel(0, 500)
        await page.waitForTimeout(60)
      }
      await expect(plain.and(page.locator(':not(.gone)'))).toHaveCount(0)
      const best = page.locator('.price-sign.best')
      const reference = page.locator('.price-sign.ref')
      await expect(best).not.toHaveClass(/gone|mini/)
      await expect(reference).not.toHaveClass(/gone|mini/)
      const box = (sign: typeof best) => sign.locator('span').evaluate((el) => el.getBoundingClientRect().toJSON())
      const [a, b] = [await box(best), await box(reference)]
      expect(a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1).toBe(
        true,
      )
      // region band: one bubble per region, no station signs unless hovered in the column
      await zoomOutTo('region')
      await expect(page.locator('.area-bubble.region:not(.mini)').first()).toBeVisible()
      await expect(towns).toHaveCount(0)
      await expect(page.locator('.price-sign:not(.best) span').first()).toHaveCSS('opacity', '0')
      await expect(page.locator('.price-sign.best span')).toHaveCSS('opacity', '0')
      await cards(page).first().hover()
      await expect(page.locator('.price-sign.hover.best span')).toHaveCSS('opacity', '1')
      await page.mouse.move(900, 300)
      await expect(page.locator('.price-sign.hover')).toHaveCount(0)
      await expect(page.locator('.price-sign.best span')).toHaveCSS('opacity', '0')
      // tapping a region bubble steps in where the bubble was, close enough to show prices there
      await mapAtRest(page)
      const { width, height } = page.viewportSize()!
      const bubble = await bubbleInTheClear(page, 'region')
      await rememberSigns(page)
      await page.mouse.click(bubble.x, bubble.y)
      await expect(map).not.toHaveAttribute('data-band', 'region')
      const prices = page.locator('.price-sign.quiet:not(.mini), .area-bubble.town:not(.mini)')
      await expect(prices.first()).toBeInViewport()
      const spot = (await mapMove(page)).now(bubble)
      expect(spot.x).toBeGreaterThan(420)
      expect(spot.x).toBeLessThan(width)
      expect(spot.y).toBeGreaterThan(0)
      expect(spot.y).toBeLessThan(height)
    },
  )

  test('tapping a town bubble steps in around it, and does not travel across the map', async ({ page }) => {
    await openFromFurtherOut(page)
    const map = page.locator('.station-map')
    await expect(map).toHaveAttribute('data-band', 'area')
    await expect(page.locator('.area-bubble.town:not(.mini)').first()).toBeVisible()
    const { width, height } = page.viewportSize()!
    const bubble = await bubbleInTheClear(page, 'town')
    await rememberSigns(page)
    await page.mouse.click(bubble.x, bubble.y)
    await mapAtRest(page)
    const move = await mapMove(page)
    // clearly closer: the town's stations are no longer one bubble
    expect(move.scale).toBeGreaterThan(2)
    // the place that was tapped is still on screen
    const spot = move.now(bubble)
    expect(spot.x).toBeGreaterThan(0)
    expect(spot.x).toBeLessThan(width)
    expect(spot.y).toBeGreaterThan(0)
    expect(spot.y).toBeLessThan(height)
    // and so is the price it advertised: on a sign, a tag or a smaller bubble (several stations of a city can
    // post that price, some of them just past the edges of the screen: one on screen is enough)
    const prices = page.locator('.price-sign:not(.mini):not(.gone) span, .area-bubble.town:not(.mini) b')
    const onScreen = () =>
      prices.filter({ hasText: bubble.price! }).evaluateAll((all) =>
        all.some((el) => {
          const { left, right, top, bottom } = el.getBoundingClientRect()
          const { innerWidth, innerHeight } = el.ownerDocument.defaultView!
          return left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight
        }),
      )
    await expect.poll(onScreen).toBe(true)
  })

  test('moving the map keeps the bubbles it shows, and takes away on the way those it leaves behind', async ({
    page,
  }) => {
    await openFromFurtherOut(page)
    const bubbles = page.locator('.area-bubble.town')
    await expect(page.locator('.area-bubble.town:not(.mini)').first()).toBeVisible()
    await mapAtRest(page)
    const { width } = page.viewportSize()!
    // every bubble on the map is marked, with where it is
    const before = await bubbles.evaluateAll((all) =>
      all.map((bubble) => {
        const { left, width } = bubble.getBoundingClientRect()
        bubble.dataset.was = String(left)
        return { text: bubble.textContent, middle: left + width / 2 }
      }),
    )
    expect(before.length).toBeGreaterThan(2)
    // a slow drag to the left, far enough to push the first bubble well off the screen, the finger still down
    const far = Math.round(Math.min(...before.map((bubble) => bubble.middle)) + 120)
    expect(far).toBeLessThan(width - 40)
    await page.mouse.move(width - 20, 260)
    await page.mouse.down()
    for (let i = 1; i <= 12; i++) {
      await page.mouse.move(width - 20 - (i * far) / 12, 260, { steps: 2 })
      await page.waitForTimeout(40)
    }
    const during = await bubbles.evaluateAll((all) =>
      all.map((bubble) => ({
        text: bubble.textContent,
        moved: bubble.dataset.was == null ? null : bubble.getBoundingClientRect().left - Number(bubble.dataset.was),
      })),
    )
    await page.mouse.up()
    // the bubbles that were there and still are have not been made again: the same ones slid with the map
    const kept = during.filter((bubble) => bubble.moved != null)
    expect(kept.length).toBeGreaterThan(1)
    for (const bubble of kept) {
      expect(Math.abs(bubble.moved! + far)).toBeLessThan(30)
    }
    // none was made again in the meantime
    expect(during.every((bubble) => bubble.moved != null)).toBe(true)
    // and the ones pushed off the screen left the map while it moved, not once it stopped
    expect(during.length).toBeLessThan(before.length)
  })

  test('while the app takes the map to a station, the prices step off it, and come back once it is there', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await openWithPosition(page)
    await mapAtRest(page)
    const tags = page.locator('.station-map .price-sign.quiet')
    expect(await tags.count()).toBeGreaterThan(5)
    // every frame while the map glides: the fewest light tags on the page, and whether the selected sign stayed
    await page.evaluate(`{
      const map = document.querySelector('.station-map')
      map.dataset.fewestTags = '999'
      const look = () => {
        if (map.classList.contains('stowing')) {
          map.dataset.glided = 'yes'
          const count = map.querySelectorAll('.price-sign.quiet').length
          map.dataset.fewestTags = String(Math.min(count, Number(map.dataset.fewestTags)))
          if (!map.querySelector('.price-sign.on')) map.dataset.lostSelected = 'yes'
        }
        requestAnimationFrame(look)
      }
      requestAnimationFrame(look)
    }`)
    await clickRow(page, false, rowAt(page, 8))
    const map = page.locator('.station-map')
    await expect(map).toHaveAttribute('data-glided', 'yes')
    await expect(map).not.toHaveClass(/stowing/)
    await mapAtRest(page)
    // on the way the light tags were off the page, the selected station's sign stayed
    await expect(map).toHaveAttribute('data-fewest-tags', '0')
    await expect(map).not.toHaveAttribute('data-lost-selected')
    // once there, they are back, and none is left waiting
    expect(await tags.count()).toBeGreaterThan(5)
    await expect(page.locator('.station-map .held')).toHaveCount(0)
  })

  for (const [where, open] of [
    ['around a position, every price shown', openWithPosition],
    ['in a town seen from further out, with its bubbles', openAtBrossard],
  ] as const) {
    test(`stations on one spot never pile up over a sign or a bubble: ${where}`, async ({ page }) => {
      await open(page)
      await expect(page.locator('.price-sign.best')).toBeVisible()
      await mapAtRest(page)
      type Rect = { left: number; right: number; top: number; bottom: number }
      const rects = (selector: string) =>
        page.locator(selector).evaluateAll((all) =>
          all.map((el) => {
            const { left, right, top, bottom } = el.getBoundingClientRect()
            return { left, right, top, bottom }
          }),
        )
      // the signs that could not all be shown whole: some are dots, some were taken off the map
      const dots = await rects('.price-sign.mini:not(.quiet):not(.gone) span')
      expect(dots.length + (await page.locator('.price-sign.gone').count())).toBeGreaterThan(2)
      const whole = await rects('.price-sign:not(.quiet):not(.mini) span, .area-bubble.town:not(.mini) > span')
      expect(whole.length).toBeGreaterThan(2)
      // two things overlap when more than a hair of one is over the other (a sign lands half a pixel off)
      const touch = (a: Rect, b: Rect, hair = 1) =>
        a.left < b.right - hair && a.right > b.left + hair && a.top < b.bottom - hair && a.bottom > b.top + hair
      const own = await rects('.position-dot')
      for (const dot of dots) {
        // a dot is drawn whole or not at all: none reaches under a sign or a bubble
        expect(whole.filter((box) => touch(dot, box))).toEqual([])
        // and no two dots are on each other, the person's own included
        expect(dots.filter((other) => touch(dot, other, 0))).toHaveLength(1)
        expect(own.filter((position) => touch(dot, position))).toEqual([])
      }
      // and where a dot reaches the edge of a sign, the sign is the one on top
      const layers = (selector: string) =>
        page.locator(selector).evaluateAll((all) => all.map((el) => Number(el.style.zIndex)))
      const above = await layers('.price-sign:not(.quiet):not(.mini)')
      const below = await layers('.price-sign.mini:not(.quiet)')
      expect(Math.min(...above)).toBeGreaterThan(Math.max(...below))
    })
  }

  /**
   * Prices with which the lowest of Montréal is at the station in the very middle of the town, where the town's
   * bubble sits: with Montréal chosen as the place, the orange sign stands right in the bubble's place.
   */
  const cheapestInTheMiddle = (stations: Saved[]) => {
    const town = (s: Saved) => s.a.split(',').pop()!.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    const middle = (values: number[]) => values.toSorted((a, b) => a - b)[values.length >> 1]
    const ofTown = stations.filter((s) => town(s) === 'montreal' && s.p.R != null)
    const [lat, lon] = [middle(ofTown.map((s) => s.lat)), middle(ofTown.map((s) => s.lon))]
    const far = (s: Saved) => Math.hypot(s.lat - lat, (s.lon - lon) * 0.7)
    ofTown.reduce((a, b) => (far(b) < far(a) ? b : a)).p.R = 120
  }
  const bubbleOf = (page: Page, name: string) =>
    page.locator('.area-bubble.town:not(.mini)').filter({ has: page.getByText(name, { exact: true }) })

  test("a town's bubble moves clear of the best price's sign instead of going", async ({ page }) => {
    await openFromFurtherOut(page, { prices: cheapestInTheMiddle })
    await expect(page.locator('.station-map')).toHaveAttribute('data-band', 'area')
    const sign = page.locator('.price-sign.best:not(.mini) span')
    await expect(sign).toHaveText('120,0')
    // the town still has its bubble, with that price
    const bubble = bubbleOf(page, 'Montréal').locator('span')
    await expect(bubble).toBeVisible()
    await expect(bubble).toContainText('120,0')
    await mapAtRest(page)
    await page.waitForTimeout(200)
    const [above, beside] = [(await sign.boundingBox())!, (await bubble.boundingBox())!]
    // beside the sign, not under it
    const apart =
      beside.x >= above.x + above.width - 1 ||
      beside.x + beside.width <= above.x + 1 ||
      beside.y >= above.y + above.height - 1 ||
      beside.y + beside.height <= above.y + 1
    expect(apart).toBe(true)
    // and still over its town: the sign's station, where the bubble would be, is within the bubble's own size of it
    const station = { x: above.x + above.width / 2, y: above.y + above.height }
    expect(Math.abs(beside.x + beside.width / 2 - station.x)).toBeLessThan(beside.width)
    expect(Math.abs(beside.y + beside.height / 2 - station.y)).toBeLessThan(beside.height + 12)
  })

  test("the best fill-up's sign stays on the map when the station right beside it is selected", async ({ page }) => {
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    await mapAtRest(page) // before the first tap (see mapAtRest)
    const best = page.locator('.price-sign.best')
    const price = await best.innerText()
    // the second best station is at the same crossing, a few steps from the best one
    await clickRow(page, false, rowAt(page, 2))
    await expect(frontCard(page)).not.toContainText('Le meilleur plein')
    await mapAtRest(page)
    await page.waitForTimeout(200)
    const selected = page.locator('.price-sign.on')
    const middle = (sign: typeof best) =>
      sign.evaluate((el) => {
        const { left, width, bottom } = el.getBoundingClientRect()
        return { x: left + width / 2, y: bottom }
      })
    const [bestAt, selectedAt] = [await middle(best), await middle(selected)]
    expect(Math.hypot(bestAt.x - selectedAt.x, bestAt.y - selectedAt.y)).toBeLessThan(30)
    // the orange sign is whole, with its price, and it is what the person sees there: nothing is drawn over it
    await expect(best).not.toHaveClass(/mini|gone/)
    await expect(best.locator('span')).toHaveText(price)
    const onTop = await best.locator('span').evaluate((span) => {
      const { left, top, width, height } = span.getBoundingClientRect()
      return [0.2, 0.5, 0.8].every((across) =>
        span.contains(span.ownerDocument.elementFromPoint(left + width * across, top + height / 2)),
      )
    })
    expect(onTop).toBe(true)
    // the selected station still shows its price, on another side of its station, clear of the orange sign
    await expect(selected).not.toHaveClass(/mini|gone/)
    await expect(selected).toHaveAttribute('data-side', /below|right|left/)
    const box = (sign: typeof best) => sign.locator('span').evaluate((el) => el.getBoundingClientRect().toJSON())
    const [a, b] = [await box(best), await box(selected)]
    const apart = a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1
    expect(apart).toBe(true)
  })
})

test.describe('road distances', () => {
  /** The small line under the card in front: its distance, "4,2 km", or "≈ 4,2 km" when it is an estimate. */
  const frontDistance = (page: Page) => frontCard(page).locator('.go-button small')
  const credit = (page: Page) => page.getByRole('link', { name: '© les contributeurs d’OpenStreetMap' })
  /**
   * South of Brossard (45,32, −73,58), the road tiles the first road distances ask for (10 km around, and the margin
   * the app adds): the other ones are asked for only once the area widens to 25 km.
   */
  const southOfBrossard = { first: ['-296_181', '-295_181', '-294_181'] }

  test(
    'with road tiles, distances are by road: no "≈", and OpenStreetMap is credited',
    { tag: '@smoke' },
    async ({ page }) => {
      await openWithPosition(page, { roads: true })
      await expect(frontCard(page)).toContainText('Le meilleur plein')
      await expect(frontDistance(page)).toHaveText(/^\d+(,\d)? km$/)
      await expect(frontCard(page).getByRole('link', { name: /^Y aller/ })).toHaveAccessibleName(/, à \d+(,\d)? km$/)
      await openList(page, false)
      const kms = await page.locator('.list-row-main small span').allInnerTexts()
      expect(kms.filter((km) => !km.startsWith('≈')).length).toBeGreaterThan(kms.length / 2)
      await expect(credit(page)).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright')
      await page.locator('.station-list .list-row:not([data-ref])').first().click()
      await detailsButton(page).click()
      await expect(frontCard(page).locator('.savings-why')).toContainText(/\d+(,\d)? km de (plus|moins), aller-retour/)
      await expect(frontCard(page).locator('.savings-why')).not.toContainText('≈')
    },
  )

  test('without road tiles, every distance is the estimate, with "≈", and nothing is credited', async ({ page }) => {
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    await expect(frontDistance(page)).toHaveText(/^≈ \d+(,\d)? km$/)
    await expect(credit(page)).toHaveCount(0)
  })

  test('arriving late, they replace the estimates without taking away the card in front', async ({ page }) => {
    // the road tiles arrive when the test has read what the estimates show
    const roads = hold()
    await openWithPosition(page, { roads: true, roadsUntil: roads.until })
    // past half a second, the ranking shows with its estimates
    await expect(frontDistance(page)).toHaveText(/^≈ /)
    const station = await frontCard(page).getByRole('heading').innerText()
    const where = await frontCard(page).locator('.card-where').innerText()
    const order = () => page.locator('.station-list .list-row-main b').allTextContents()
    const before = await order()
    // then the road distances: the same station stays in front, the others take their new places
    roads.letGo()
    await expect(page.locator('.list-row-main small span').first()).not.toHaveText(/^≈ /, { timeout: 10_000 })
    await expect(frontCard(page).getByRole('heading')).toHaveText(station)
    await expect(frontCard(page).locator('.card-where')).toHaveText(where)
    await expect(frontDistance(page)).toHaveText(/^\d+(,\d)? km$/)
    expect(await order()).not.toEqual(before)
  })

  test('arriving late in two steps, as they widen the area, neither step takes away the card in front', async ({
    page,
  }) => {
    // every station the card in front shows, from the first
    await page.addInitScript(`
      window.seen = []
      new MutationObserver(() => {
        const shown = document.querySelector('article[data-on] .card-where')?.textContent
        if (shown && shown !== window.seen.at(-1)) window.seen.push(shown)
      }).observe(document, { subtree: true, childList: true, characterData: true })
    `)
    // South of Brossard, the estimates put Candiac in front. The first road distances (10 km around) widen the area
    // to 25 km, where Costco Brossard, still estimated, is the best fill-up; the second ones measure it.
    // Each step's road tiles arrive when the test has seen what the step before shows.
    const first = hold()
    const wider = hold()
    await prepare(page, {
      roads: true,
      roadsUntil: (tile) => (southOfBrossard.first.includes(tile) ? first.until : wider.until),
    })
    await page.context().grantPermissions(['geolocation'])
    await page.context().setGeolocation({ latitude: 45.32, longitude: -73.58 })
    await page.addInitScript(() => localStorage.setItem('jauge.start', JSON.stringify({ at: 'position' })))
    await page.goto('/')
    await expect(frontDistance(page)).toHaveText(/^≈ /)
    await expect(frontCard(page).locator('.card-where')).toContainText('Candiac')
    first.letGo()
    await expect(page.getByText('à moins de 25 km').first()).toBeVisible({ timeout: 10_000 })
    wider.letGo()
    await expect(frontDistance(page)).toHaveText(/^\d+(,\d)? km$/, { timeout: 10_000 })
    await expect(frontCard(page).locator('.card-where')).toContainText('Candiac')
    expect(await page.evaluate('window.seen')).toEqual([await frontCard(page).locator('.card-where').innerText()])
  })
})

test.describe('settings', () => {
  test('litres and the car change the savings, and are remembered', { tag: '@smoke' }, async ({ page }) => {
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    const before = await frontCard(page).locator('.card-savings b .odometer').getAttribute('aria-label')
    await page.getByRole('button', { name: 'Réglages' }).click()
    const settings = page.getByRole('dialog', { name: 'Réglages' })
    await settings.getByRole('button', { name: '5 litres de plus' }).click()
    await expect(settings.getByLabel('55 litres')).toBeVisible()
    await expect(frontCard(page).locator('.card-savings b .odometer')).not.toHaveAttribute('aria-label', before!)
    await settings.getByRole('radio', { name: 'VUS ou camion' }).click()
    await expect(settings.getByText('11,0')).toBeVisible()
    await page.reload()
    await expectFillUp(page, 'Régulier', 55)
    await page.getByRole('button', { name: 'Réglages' }).click()
    await expect(
      page.getByRole('dialog', { name: 'Réglages' }).getByRole('radio', { name: 'VUS ou camion' }),
    ).toBeChecked()
  })

  test('the average and the town and highway pair keep their own numbers, and are remembered', async ({ page }) => {
    await openWithPosition(page)
    await page.getByRole('button', { name: 'Réglages' }).click()
    const settings = page.getByRole('dialog', { name: 'Réglages' })
    const town = settings.getByRole('group', { name: 'Consommation en ville' })
    const highway = settings.getByRole('group', { name: 'Consommation sur la route' })
    await settings.getByRole('radio', { name: 'Ville et route' }).click()
    // 8 L/100 km on average starts at 9,0 in town and 6,8 on the highway
    await expect(town).toContainText('9,0')
    await expect(highway).toContainText('6,8')
    // a hybrid: less in town (6,5) than on the highway (6,8)
    for (let i = 0; i < 5; i++) await settings.getByRole('button', { name: 'Consomme moins en ville' }).click()
    await expect(town).toContainText('6,5')
    await settings.getByRole('radio', { name: 'Moyenne', exact: true }).click()
    await expect(settings.getByRole('group', { name: 'Consommation moyenne' })).toContainText('8,0')
    // a car picture sets the average and uses it; the pair stays as it was
    await settings.getByRole('radio', { name: 'VUS ou camion' }).click()
    await expect(settings.getByRole('radio', { name: 'Moyenne', exact: true })).toBeChecked()
    await expect(settings.getByRole('group', { name: 'Consommation moyenne' })).toContainText('11,0')
    await settings.getByRole('radio', { name: 'Ville et route' }).click()
    await expect(town).toContainText('6,5')
    await expect(highway).toContainText('6,8')
    await page.reload()
    await page.getByRole('button', { name: 'Réglages' }).click()
    await expect(
      page.getByRole('dialog', { name: 'Réglages' }).getByRole('radio', { name: 'Ville et route' }),
    ).toBeChecked()
    await expect(
      page.getByRole('dialog', { name: 'Réglages' }).getByRole('group', { name: 'Consommation en ville' }),
    ).toContainText('6,5')
  })

  test('"Y aller" opens the maps app chosen in the settings', async ({ page }) => {
    await openWithPosition(page)
    const go = frontCard(page).getByRole('link', { name: /Y aller/ })
    await expect(go).toHaveAttribute('href', /google\.com\/maps\/dir/)
    await page.getByRole('button', { name: 'Réglages' }).click()
    await page.getByRole('dialog', { name: 'Réglages' }).getByRole('radio', { name: 'Waze' }).click()
    await expect(go).toHaveAttribute('href', /waze\.com/)
  })

  test('the theme follows the device until one is chosen, and the choice is remembered', async ({ page }) => {
    await openWithPosition(page)
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await page.getByRole('button', { name: 'Réglages' }).click()
    await page.getByRole('dialog', { name: 'Réglages' }).getByRole('radio', { name: 'Sombre' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  })
})

test.describe('prices we could not collect lately', () => {
  test("are replaced by the Régie's own, for the same stations", { tag: '@smoke' }, async ({ page }) => {
    await openWithPosition(page)
    await clickRow(page, false, rowAt(page, 4))
    await frontCard(page)
      .getByRole('button', { name: /Voir les détails/ })
      .click()
    await frontCard(page).getByRole('button', { name: 'Ma référence' }).click()
    await expect(frontCard(page)).toContainText('Ta référence')
    const name = await frontCard(page).getByRole('heading').innerText()
    const price = frontCard(page).locator('.odometer').first()
    const before = Number((await price.getAttribute('aria-label'))!.replace(',', '.'))

    // two hours later our prices have not moved, and the person comes back to the app
    await page.route(FEED, (r) =>
      r.fulfill({ contentType: 'application/geo+json', body: feedAsOf('2026-11-26T23:25:00.4598746Z') }),
    )
    await page.clock.setFixedTime(new Date('2026-11-26T23:30:00Z'))
    await page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    await expect(price).toHaveAttribute('aria-label', (before - 20).toFixed(1).replace('.', ','))
    await expect(frontCard(page).getByRole('heading')).toHaveText(name)
    await expect(frontCard(page)).toContainText('Ta référence')
    await expect(page.getByText(/Prix déclarés par les stations à la Régie/).first()).toBeVisible()
    await expect(page.getByText(/pas à jour/)).toHaveCount(0)
  })

  test('say so as soon as they turn an hour old, even while the next request stalls', async ({ page }) => {
    // 59 minutes old when the app opens
    await openAtBrossard(page, { timers: true, pricesAsOf: '2026-11-26T20:31:00Z' })
    await expect(page.getByText(/autour de Brossard/).first()).toBeVisible()
    await expect(page.getByText(/pas à jour/)).toHaveCount(0)
    // from now on GitHub never answers
    await page.route(`${DATA}stations.json`, () => {})
    await page.clock.fastForward('02:00')
    await expect(page.getByText(/pas à jour depuis le 26 nov\. à 15 h/).first()).toBeVisible()
  })

  test('say since when they are out of date, when the Régie cannot be reached either', async ({ page }) => {
    await openWithPosition(page)
    await expect(page.getByText(/Prix déclarés par les stations à la Régie/).first()).toBeVisible()
    await page.route(`${DATA}stations.json`, (r) =>
      r.fulfill({ contentType: 'application/json', body: stationsAsOf('2026-11-22T19:10:00Z') }),
    )
    await page.reload()
    await expect(page.getByText(/pas à jour depuis le 22 nov\. à 14 h/).first()).toBeVisible()
  })
})

// A computer: the stations stand in a column beside the map, as cards or as a list (docs/adr/0010).
test.describe('on a wide screen', { tag: '@wide' }, () => {
  const rows = (page: Page) => page.locator('.station-list .list-row')
  const selectedRow = (page: Page) => page.locator('.station-list .list-row[data-on]')
  const rowDetails = (page: Page) => page.locator('.station-list .row-more[data-open]')
  const opener = (card: Locator) => card.getByRole('button', { name: /^(Voir|Fermer) les détails/ })
  const reference = (page: Page) => page.locator('.station-list .list-row[data-ref]')
  const settings = (page: Page) => page.getByRole('dialog', { name: 'Réglages' })
  const edges = (of: Locator) =>
    of.evaluate((el) => {
      const { left, top, right, bottom } = el.getBoundingClientRect()
      return { left, top, right, bottom }
    })

  test(
    'a click selects a station, the round button opens its details, and selecting another closes them',
    { tag: '@smoke' },
    async ({ page }) => {
      await openWithPosition(page)
      await expect(frontCard(page)).toContainText('Le meilleur plein')
      await mapAtRest(page)
      const dot = page.locator('.position-dot')
      const before = await dot.boundingBox()
      // a click on a card: it comes in front, the map goes to its station, and its details stay closed
      const third = cards(page).nth(2)
      await third.click()
      await expect(third).toHaveAttribute('data-on')
      await expect(third).toHaveAttribute('aria-current', 'true')
      await expect(opener(third)).toHaveAttribute('aria-expanded', 'false')
      await expect(third.getByRole('button', { name: 'Ma référence' })).toHaveCount(0)
      await expect.poll(() => dot.boundingBox()).not.toEqual(before)
      await expect(page.locator('.price-sign.on')).toBeInViewport()
      // its round button opens them, in the card itself; selecting another card closes them
      await opener(third).click()
      await expect(opener(third)).toHaveAttribute('aria-expanded', 'true')
      await expect(third.getByRole('button', { name: 'Ma référence' })).toBeVisible()
      await expect(third.getByRole('img', { name: /Prix des 7 derniers jours/ })).toBeVisible()
      await cards(page).nth(1).click()
      await expect(cards(page).nth(1)).toHaveAttribute('data-on')
      await expect(page.locator('article[data-open]')).toHaveCount(0)
      await expect(detailsButton(page)).toHaveAttribute('aria-expanded', 'false')
      // the same in the list: a row selects, its button opens, another row or button closes the previous one
      await showAs(page, 'Liste')
      await rows(page).nth(4).click()
      await expect(rows(page).nth(4)).toHaveAttribute('data-on')
      await expect(rowDetails(page)).toHaveCount(0)
      const openerOf = (nth: number) => page.locator('.station-list li').nth(nth).locator('.row-open')
      await openerOf(4).click()
      await expect(rowDetails(page).getByRole('button', { name: 'Ma référence' })).toBeVisible()
      await expect(rowDetails(page).getByLabel('D’où vient ce montant')).toContainText('Détour')
      await openerOf(6).click()
      await expect(openerOf(6)).toHaveAttribute('aria-expanded', 'true')
      await expect(openerOf(4)).toHaveAttribute('aria-expanded', 'false')
      await expect(rowDetails(page)).toHaveCount(1)
      await expect(rows(page).nth(6)).toHaveAttribute('data-on')
      await rows(page).nth(2).click()
      await expect(rowDetails(page)).toHaveCount(0)
      await expect(rows(page).nth(2)).toHaveAttribute('data-on')
    },
  )

  test('a price on the map selects its station too, and opens nothing', async ({ page }) => {
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    await mapAtRest(page)
    const closest = await reference(page).getAttribute('aria-label')
    // a light tag: a station that has no card
    const tag = page.locator('.price-sign.quiet:not(.mini)').first()
    const price = await tag.innerText()
    await tag.dispatchEvent('click')
    await expect(frontCard(page).locator('.card-price .odometer')).toHaveAttribute('aria-label', price)
    await expect(detailsButton(page)).toHaveAttribute('aria-expanded', 'false')
    // it is only looked at: the reference is still the closest station
    await expect(frontCard(page)).not.toContainText('Ta référence')
    await expect(reference(page)).toHaveAttribute('aria-label', closest!)
  })

  test('Enter opens the details of the selected station, Escape closes them', async ({ page }) => {
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    // with the keyboard on nothing in particular, Enter is about the selected station
    await page.keyboard.press('Enter')
    await expect(detailsButton(page)).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('Escape')
    await expect(detailsButton(page)).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    await expect(detailsButton(page)).toHaveAttribute('aria-expanded', 'false')
    // on a card: Space selects it, Enter opens its details
    await cards(page).nth(1).focus()
    await page.keyboard.press('Space')
    await expect(cards(page).nth(1)).toHaveAttribute('data-on')
    await expect(detailsButton(page)).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('Enter')
    await expect(cards(page).nth(1).getByRole('button', { name: 'Ma référence' })).toBeVisible()
    // Escape closes one thing at a time: the price report, then the details
    await cards(page).nth(1).getByRole('button', { name: 'Prix inexact ?' }).click()
    const report = page.getByRole('dialog', { name: 'Signaler un prix inexact' })
    await expect(report).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(report).toHaveCount(0)
    await expect(detailsButton(page)).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('Escape')
    await expect(detailsButton(page)).toHaveAttribute('aria-expanded', 'false')
    // on a row of the list: the same two keys
    await showAs(page, 'Liste')
    await rows(page).nth(3).focus()
    await page.keyboard.press('Space')
    await expect(rows(page).nth(3)).toHaveAttribute('data-on')
    await expect(rowDetails(page)).toHaveCount(0)
    await page.keyboard.press('Enter')
    await expect(rowDetails(page)).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(rowDetails(page)).toHaveCount(0)
  })

  test('the arrows go from station to station, and "/" asks where to look', async ({ page }) => {
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    await showAs(page, 'Liste')
    await rows(page).first().focus()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    await expect(selectedRow(page)).toHaveAccessibleName(/^3\. /)
    // the keyboard goes with the selection
    await expect(rows(page).nth(2)).toBeFocused()
    await page.keyboard.press('ArrowUp')
    await expect(selectedRow(page)).toHaveAccessibleName(/^2\. /)
    // from the round button at the end of a row, and from inside its open details, the same
    await page.locator('.station-list li[data-on] .row-open').focus()
    await page.keyboard.press('ArrowDown')
    await expect(selectedRow(page)).toHaveAccessibleName(/^3\. /)
    await expect(rows(page).nth(2)).toBeFocused()
    await page.keyboard.press('Enter')
    await rowDetails(page).getByRole('button', { name: 'Ma référence' }).focus()
    await page.keyboard.press('ArrowUp')
    await expect(selectedRow(page)).toHaveAccessibleName(/^2\. /)
    await expect(rows(page).nth(1)).toBeFocused()
    await expect(rowDetails(page)).toHaveCount(0)
    await page.keyboard.press('End')
    await expect(selectedRow(page)).toHaveAccessibleName(/^60\. /)
    await expect(selectedRow(page)).toBeInViewport()
    await page.keyboard.press('PageUp')
    await expect(selectedRow(page)).not.toHaveAccessibleName(/^60\. /)
    await page.keyboard.press('Home')
    await expect(selectedRow(page)).toHaveAccessibleName(/^1\. /)
    await expect(selectedRow(page)).toBeInViewport()
    // walking never changes the reference
    await expect(reference(page)).toHaveCount(1)
    await expect(page.locator('.station-list .list-row[data-ref][data-on]')).toHaveCount(0)
    await page.keyboard.press('/')
    const search = page.getByRole('dialog', { name: 'Choisir un endroit' })
    await expect(search.getByPlaceholder('Ville ou village')).toBeFocused()
    // closed, the keyboard is back on what opened it
    await page.keyboard.press('Escape')
    await expect(search).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Tu regardes autour de/ })).toBeFocused()
  })

  test('with the keyboard, the controls and the stations come before the prices on the map', async ({ page }) => {
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    await mapAtRest(page)
    const where = async () =>
      page.locator('.app').evaluate((app) => {
        const at = app.ownerDocument.activeElement
        return at?.closest('.station-map')
          ? 'map'
          : at?.closest('.column-head')
            ? 'views'
            : at?.closest('.column')
              ? 'stations'
              : at?.closest('.wide-controls')
                ? 'controls'
                : 'other'
      })
    const seen: string[] = []
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab')
      seen.push(await where())
    }
    expect(seen[0]).toBe('controls')
    expect(seen).toContain('stations')
    expect(seen).not.toContain('map')
    // in the column, the two views come first, then the stations they show
    expect(seen.indexOf('views')).toBeGreaterThan(seen.lastIndexOf('controls'))
    expect(seen.indexOf('stations')).toBeGreaterThan(seen.lastIndexOf('views'))
  })

  test('every row of the list can be looked at, and only "Ma référence" changes the reference', async ({ page }) => {
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    await showAs(page, 'Liste')
    const closest = await reference(page).getAttribute('aria-label')
    const count = await rows(page).count()
    expect(count).toBeGreaterThan(20)
    // rows that have a card, rows that have none, down to the last
    for (const nth of [1, 13, 30, count - 1]) {
      await rows(page).nth(nth).click()
      await expect(rows(page).nth(nth)).toHaveAttribute('data-on')
      await expect(selectedRow(page)).toHaveCount(1)
      await expect(reference(page)).toHaveAttribute('aria-label', closest!)
    }
    // the last one has its details like any other, and is the reference only once "Ma référence" says so
    await page
      .getByRole('button', { name: /^Voir les détails : / })
      .last()
      .click()
    await expect(rowDetails(page).getByLabel('D’où vient ce montant')).toContainText('Prix')
    await rowDetails(page).getByRole('button', { name: 'Ma référence' }).click()
    await expect(reference(page)).not.toHaveAttribute('aria-label', closest!)
    await expect(page.locator('.station-list .list-row[data-ref][data-on]')).toHaveCount(1)
    await showAs(page, 'Fiches')
    await expect(frontCard(page)).toContainText('Ta référence')
  })

  test('opens on the cards when the window shows three of them, else on the list; the view chosen is remembered', async ({
    page,
  }) => {
    const liste = page.getByRole('radio', { name: 'Liste', exact: true })
    const fiches = page.getByRole('radio', { name: 'Fiches', exact: true })
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    // 860 px of height: three whole cards between the column's head and its foot
    await expect(fiches).toBeChecked()
    const foot = await edges(page.locator('.column-foot'))
    for (const nth of [0, 1, 2]) {
      await expect(cards(page).nth(nth)).toBeVisible()
      expect((await edges(cards(page).nth(nth))).bottom).toBeLessThan(foot.top)
    }
    await expect(rows(page).first()).toBeHidden()
    // a shorter window has no room for three: the list
    await page.setViewportSize({ width: 1440, height: 720 })
    await expect(liste).toBeChecked()
    await expect(rows(page).first()).toBeVisible()
    await expect(cards(page).first()).toBeHidden()
    await page.setViewportSize({ width: 1440, height: 860 })
    await expect(fiches).toBeChecked()
    // chosen by hand, a view is kept: in a window of any height, and on the next visit
    await showAs(page, 'Liste')
    await page.reload()
    await expect(liste).toBeChecked()
    await expect(rows(page).first()).toBeVisible()
    await showAs(page, 'Fiches')
    await page.setViewportSize({ width: 1440, height: 720 })
    await page.reload()
    await expect(fiches).toBeChecked()
    await expect(cards(page).first()).toBeVisible()
  })

  test('the settings and the fill-up menu hang over the map and never cover the column', async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 860 })
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    await detailsButton(page).click()
    for (const width of [1200, 1440]) {
      await page.setViewportSize({ width, height: 860 })
      const column = await edges(page.locator('.column'))
      const beside = async (panel: Locator, what: string) => {
        await expect(panel).toBeVisible()
        const box = await edges(panel)
        expect(box.left, `${what} at ${width} px`).toBeGreaterThanOrEqual(column.right)
        expect(box.right, `${what} at ${width} px`).toBeLessThanOrEqual(width)
        expect(box.bottom, `${what} at ${width} px`).toBeLessThanOrEqual(860)
      }
      await page.getByRole('button', { name: 'Réglages' }).click()
      await beside(settings(page), 'the settings')
      // the details open in the column are still whole in view beside them
      await expect(frontCard(page).getByRole('button', { name: 'Ma référence' })).toBeVisible()
      await page.keyboard.press('Escape')
      await fillButton(page).click()
      await beside(fillMenu(page), 'the fill-up menu')
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: /Tu regardes autour de/ }).click()
      await beside(page.getByRole('dialog', { name: 'Choisir un endroit' }), 'the place search')
      await page.keyboard.press('Escape')
      await frontCard(page).getByRole('button', { name: 'Prix inexact ?' }).click()
      await beside(page.getByRole('dialog', { name: 'Signaler un prix inexact' }), 'the price report')
      await page.keyboard.press('Escape')
    }
  })

  test(
    'in the overview of a place, a station is looked at first; "Partir d’ici" starts from it and closes details',
    { tag: '@smoke' },
    async ({ page }) => {
      await openAtBrossard(page)
      await mapAtRest(page)
      // by posted price, the cheapest first: it is the one looked at until another is selected
      const plain = overviewRows(page)
      await expect(plain.first()).toHaveAttribute('data-on')
      const start = page.locator('.station-list .row-start[data-open]')
      // nothing is compared yet: what the fill-up costs there, 50 L at 133,1 ¢
      await expect(start.locator('.row-cost b .odometer')).toHaveAttribute('aria-label', '66,55 $')
      await expect(start.locator('.row-cost')).toContainText('pour ton plein')
      // another station: selected, and nothing is ranked
      await plain.nth(3).click()
      await expect(plain.nth(3)).toHaveAttribute('data-on')
      await expect(plain.first()).not.toHaveAttribute('data-on')
      await expect(cards(page)).toHaveCount(0)
      await expect(page.getByText('autour de Brossard')).toBeVisible()
      const price = Number(
        (await plain.nth(3).getAttribute('aria-label'))!.match(/([\d,]+) cents/)![1].replace(',', '.'),
      )
      await expect(start.locator('.row-cost b .odometer')).toHaveAttribute(
        'aria-label',
        `${(price / 2).toFixed(2).replace('.', ',')} $`,
      )
      // its details open (other fuels, chart, price report); "Partir d'ici" closes them so the ranking starts folded
      await page
        .getByRole('button', { name: /^Voir les détails : / })
        .nth(3)
        .click()
      await expect(rowDetails(page).getByRole('img', { name: /Prix des 7 derniers jours/ })).toBeVisible()
      await expect(rowDetails(page).getByRole('button', { name: 'Prix inexact ?' })).toBeVisible()
      const name = await plain.nth(3).locator('.list-row-main b').innerText()
      await start.getByRole('button', { name: 'Partir d’ici' }).click()
      await expect(page.getByText(/à moins de \d+ km/)).toBeVisible()
      await expect(frontCard(page)).toContainText('Ta référence')
      await expect(frontCard(page).getByRole('heading')).toHaveText(name)
      await expect(detailsButton(page)).toHaveAttribute('aria-expanded', 'false')
      await expect(page.locator('article[data-open]')).toHaveCount(0)
      await expect(page.getByRole('radiogroup', { name: 'Affichage des stations' })).toBeVisible()
    },
  )

  test('in an overview, the strip a selected row unfolds is brought whole into view', async ({ page }) => {
    // with the unfolding itself: it is what used to leave the strip under the edge of the column
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await openAtBrossard(page)
    await expect(overviewRows(page).first()).toHaveAttribute('data-on')
    await page.keyboard.press('End')
    await expect(overviewRows(page).last()).toHaveAttribute('data-on')
    const start = page.locator('.row-start[data-open]').getByRole('button', { name: 'Partir d’ici' })
    await expect(start).toBeInViewport({ ratio: 1 })
    // and a row in the middle of the list, reached with the arrows from the top
    await page.keyboard.press('Home')
    await expect(overviewRows(page).first()).toHaveAttribute('data-on')
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('ArrowDown')
      await expect(overviewRows(page).nth(i + 1)).toHaveAttribute('data-on')
      await expect(start).toBeInViewport({ ratio: 1 })
    }
  })

  test('a selected station that is not ranked has its row in the list: last, without a rank', async ({ page }) => {
    await openWithPosition(page)
    await page.getByRole('button', { name: 'Réglages' }).click()
    await settings(page).getByRole('radio', { name: '5 km', exact: true }).click()
    await page.keyboard.press('Escape')
    await showAs(page, 'Liste')
    await mapAtRest(page)
    // click a price on the map past the 5 km compared: it is selected, and not ranked
    const listed = await page
      .locator('.station-list li[data-row]')
      .evaluateAll((all) => all.map((li) => li.dataset.row))
    const tagId = await page
      .locator('.price-sign.quiet:not(.mini)')
      .evaluateAll(
        (all, ranked) =>
          all
            .map((tag) => ({ id: tag.getAttribute('data-id')!, rect: tag.getBoundingClientRect() }))
            .find((tag) => !ranked.includes(tag.id) && tag.rect.left > 440 && tag.rect.right < 1420)?.id,
        listed,
      )
    expect(tagId).toBeDefined()
    await page.locator(`.price-sign[data-id="${tagId}"]`).dispatchEvent('click')
    const kept = page.locator('.station-list li[data-kept]')
    await expect(kept).toHaveAttribute('data-on')
    await expect(selectedRow(page)).toHaveCount(1)
    await expect(kept.locator('.list-row-rank')).toHaveText('')
    await expect(kept).toBeInViewport()
    // its details open like any other row's
    await kept.locator('.row-open').click()
    await expect(rowDetails(page).getByLabel('D’où vient ce montant')).toContainText('Prix')
    await page.keyboard.press('Escape')
    await expect(rowDetails(page)).toHaveCount(0)
    // the arrows start from it: up is the last ranked row, not the top of the list. No longer selected, it goes
    const ranked = await rows(page).count()
    await kept.locator('.list-row').focus()
    await page.keyboard.press('ArrowUp')
    await expect(selectedRow(page)).toHaveAccessibleName(new RegExp(`^${ranked - 1}\\. `))
    await expect(kept).toHaveCount(0)
  })

  test('the price report opened from the list hangs level with its button, and gives the keyboard back to it', async ({
    page,
  }) => {
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    await showAs(page, 'Liste')
    await page
      .getByRole('button', { name: /^Voir les détails : / })
      .nth(2)
      .click()
    const button = rowDetails(page).getByRole('button', { name: 'Prix inexact ?' })
    await button.click()
    const report = page.getByRole('dialog', { name: 'Signaler un prix inexact' })
    await expect(report).toBeVisible()
    // 8 px under the button of the row (the card of the same station has one too, out of sight)
    await expect
      .poll(async () => Math.abs((await edges(report)).bottom - (await edges(button)).bottom - 8))
      .toBeLessThanOrEqual(1)
    // whole in the window, under the row of controls
    expect((await edges(report)).top).toBeGreaterThanOrEqual((await edges(page.locator('.wide-controls'))).bottom)
    await page.keyboard.press('Escape')
    await expect(report).toHaveCount(0)
    await expect(button).toBeFocused()
  })

  test('a click on the selected card, its details open, brings the map back to its station', async ({ page }) => {
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    await detailsButton(page).click()
    await expect(detailsButton(page)).toHaveAttribute('aria-expanded', 'true')
    const here = page.getByRole('button', { name: /Chercher les stations autour de/ })
    await awayFromStart(page)
    await expect(here).toBeVisible()
    // in its details a click beside the buttons does nothing; on the rest of the card, the map goes back
    await frontCard(page).locator('.other-fuels').click()
    await expect(here).toBeVisible()
    await frontCard(page).locator('.card-figures').click()
    await expect(here).toHaveCount(0)
    await expect(page.locator('.position-dot')).toBeInViewport()
    await expect(detailsButton(page)).toHaveAttribute('aria-expanded', 'true')
  })

  test('the price under the mouse says whose it is, and its row lights up; a row lights its price', async ({
    page,
  }) => {
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    await mapAtRest(page)
    await showAs(page, 'Liste')
    // a price in the middle of the map
    const tags = page.locator('.price-sign.quiet:not(.mini)')
    const spots = await tags.evaluateAll((all) =>
      all.map((tag) => {
        const { x, y, width, height } = tag.getBoundingClientRect()
        return { id: tag.getAttribute('data-id')!, x: x + width / 2, y: y + height / 2 }
      }),
    )
    const one = spots.find((spot) => spot.x > 600 && spot.x < 1200 && spot.y > 200 && spot.y < 700)!
    await page.mouse.move(one.x, one.y)
    const tip = page.getByRole('tooltip')
    await expect(tip).toBeVisible()
    // just above its price, in the middle of it
    const price = await edges(page.locator(`.price-sign[data-id="${one.id}"] > span`))
    const over = await edges(tip)
    expect(Math.abs((over.left + over.right) / 2 - (price.left + price.right) / 2)).toBeLessThanOrEqual(2)
    expect(over.bottom).toBeLessThanOrEqual(price.top + 12)
    expect(over.bottom).toBeGreaterThanOrEqual(price.top - 14)
    const row = page.locator(`.station-list li[data-row="${one.id}"]`)
    await expect(row).toHaveAttribute('data-hover')
    // (its row may be out of view, skipped: what it says is read from the page, not from what is drawn)
    await expect(tip.locator('b')).toHaveText((await row.locator('.list-row-main b').textContent()) ?? '-')
    // the mouse on a row: its price on the map stands out; the map has not moved
    const dot = await page.locator('.position-dot').boundingBox()
    await rows(page).nth(1).hover()
    await expect(tip).toHaveCount(0)
    await expect(page.locator('.price-sign.hover')).toHaveCount(1)
    // a station the map does not show waits at its edge, as a price with an arrow
    await page.locator('.column-list').evaluate((list) => list.scrollTo(0, list.scrollHeight))
    await rows(page).last().hover()
    await expect(page.locator('.edge-tag')).toBeVisible()
    await expect(page.locator('.edge-tag')).toHaveText(
      await rows(page)
        .last()
        .locator('.list-row-price')
        .evaluate((pill) => pill.firstChild!.textContent!),
    )
    expect(await page.locator('.position-dot').boundingBox()).toEqual(dot)
    await page.mouse.move(900, 500)
    await expect(page.locator('.edge-tag')).toHaveCount(0)
    await expect(page.locator('.price-sign.hover')).toHaveCount(0)
  })

  test('a price that is not among the stations compared says whose it is too, clear of the controls', async ({
    page,
  }) => {
    await openWithPosition(page)
    await page.getByRole('button', { name: 'Réglages' }).click()
    await settings(page).getByRole('radio', { name: '5 km', exact: true }).click()
    await page.keyboard.press('Escape')
    await showAs(page, 'Liste')
    await mapAtRest(page)
    // the map shows more than the 5 km compared: prices with no row in the list, the highest of them by the controls
    const listed = await page
      .locator('.station-list li[data-row]')
      .evaluateAll((all) => all.map((li) => li.dataset.row))
    const tags = await page.locator('.price-sign.quiet:not(.mini)').evaluateAll((all) =>
      all.map((tag) => {
        const { x, y, width, height } = tag.getBoundingClientRect()
        return { id: tag.getAttribute('data-id')!, x: x + width / 2, y: y + height / 2 }
      }),
    )
    const column = await edges(page.locator('.column'))
    const others = tags
      .filter(
        (tag) => !listed.includes(tag.id) && tag.x > column.right + 20 && tag.x < 1420 && tag.y > 0 && tag.y < 840,
      )
      .sort((a, b) => a.y - b.y)
    expect(others.length).toBeGreaterThan(0)
    const controls = await edges(page.locator('.wide-controls'))
    const tip = page.getByRole('tooltip')
    for (const one of [others[0], others.at(-1)!]) {
      await page.mouse.move(one.x, one.y)
      // who and where; nothing is compared with it, so no amount
      await expect(tip.locator('b')).not.toBeEmpty()
      await expect(tip.locator('em')).toHaveCount(0)
      const box = await edges(tip)
      expect(box.top).toBeGreaterThanOrEqual(controls.bottom)
      expect(box.left).toBeGreaterThanOrEqual(column.right)
      expect(box.right).toBeLessThanOrEqual(1440)
      await page.mouse.move(700, 500)
      await expect(tip).toHaveCount(0)
    }
  })

  test('under 1200 px the window gets the phone’s layout', { tag: '@smoke' }, async ({ page }) => {
    await openWithPosition(page)
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    const column = page.locator('.column')
    const phoneList = page.getByRole('button', { name: 'Liste', exact: true })
    await expect(column).toBeVisible()
    await page.setViewportSize({ width: 1200, height: 860 })
    await expect(column).toBeVisible()
    await expect(phoneList).toHaveCount(0)
    await page.setViewportSize({ width: 1199, height: 860 })
    await expect(column).toHaveCount(0)
    await expect(phoneList).toBeVisible()
    await expect(page.locator('.card-rail')).toBeVisible()
    // what was in front still is
    await expect(frontCard(page)).toContainText('Le meilleur plein')
  })
})

test.describe('in the dark', () => {
  test.use({ colorScheme: 'dark' })
  test('the controls over the map stand out from it', { tag: ['@smoke', '@both'] }, async ({ page }) => {
    await openWithPosition(page)
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(frontCard(page)).toContainText('Le meilleur plein')
    // how much lighter one colour is than another, as a contrast ratio (1: the same; 21: white on black)
    const contrast = (control: ReturnType<Page['locator']>) =>
      control.evaluate((el) => {
        const light = (colour: string) => {
          const parts = colour
            .match(/[\d.]+/g)!
            .slice(0, 3)
            .map(Number)
          const [r, g, b] = parts.map((part) =>
            part / 255 <= 0.04045 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4,
          )
          return 0.2126 * r + 0.7152 * g + 0.0722 * b
        }
        const styleOf = (of: unknown) => el.ownerDocument.defaultView!.getComputedStyle(of)
        const map = styleOf(el.ownerDocument.querySelector('.station-map')).backgroundColor
        return (light(styleOf(el).backgroundColor) + 0.05) / (light(map) + 0.05)
      })
    // the controls that float over the map
    for (const control of ['.place-chip', '.fuel-chip', '.settings-button', '.recentre']) {
      await expect(page.locator(control)).toBeVisible()
      expect(await contrast(page.locator(control)), control).toBeGreaterThan(1.5)
    }
  })
})

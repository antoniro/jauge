import { expect, test, type Page } from '@playwright/test'
import { mapAtRest, openWithPosition, prepare } from './support.ts'

test('one stop on a trip, with a limit on remaining range @both', async ({ page }) => {
  await openWithPosition(page, { roads: true })
  await page.getByRole('button', { name: /Changer d’endroit/ }).click()
  await page.getByRole('button', { name: 'Sur mon trajet' }).click()
  const planner = page.getByRole('dialog', { name: 'Sur mon trajet' })
  await planner.getByLabel('Destination', { exact: true }).fill('Brossard')
  await planner.getByRole('button', { name: /Brossard/ }).click()
  await planner.getByText('Trouver un arrêt').click()
  await expect(planner.getByRole('alert')).toContainText('destination différente')
  await planner.getByRole('button', { name: /Destination.*Modifier/ }).click()
  await planner.getByLabel('Destination', { exact: true }).fill('Longueuil')
  await planner.getByRole('button', { name: /^Longueuil,/ }).click()
  await planner.getByText('Trouver un arrêt').click()
  await expect(planner.getByText('Meilleur arrêt')).toBeVisible()
  const link = planner.getByRole('link', { name: /Google Maps/ }).first()
  await expect(link).toHaveAttribute('href', /destination=.+&waypoints=.+&travelmode=driving/)
  await expect(planner.locator('.trip-pin')).toHaveCount(2)
  await expect(planner.locator('.trip-best')).toBeInViewport()
  // the map draws the drive through the best stop, and the sum behind the amount is one tap away
  await expect(planner.locator('.trip-map')).toHaveAttribute('data-route', 'stop')
  const why = planner.getByRole('button', { name: /Détail/ })
  await expect(planner.getByText('Prix à la pompe')).toHaveCount(0)
  await why.click()
  await expect(planner.getByText('Prix à la pompe')).toBeVisible()
  await expect(planner.getByText('Essence pour le détour')).toBeVisible()
  await why.click()
  await expect(planner.getByText('Prix à la pompe')).toHaveCount(0)
  await planner.getByLabel('Autonomie').focus()
  await planner.getByLabel('Autonomie').fill('0')
  await expect(planner.getByText(/Aucune station/)).toBeVisible()
  await expect(planner.getByLabel('Autonomie')).toBeFocused()
  await planner.getByLabel('Autonomie').fill('')
  await expect(planner.getByText('Meilleur arrêt')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(planner).toHaveCount(0)
})

test('the first-visit tour waits until the planner closes @both', async ({ page }) => {
  await openWithPosition(page, { tour: true, timers: true })
  const place = page.getByRole('button', { name: /Changer d’endroit/ })
  await place.click()
  await page.getByRole('button', { name: 'Sur mon trajet' }).click()
  const destination = page.getByLabel('Destination', { exact: true })
  await destination.focus()
  await page.clock.fastForward(1500)
  await page.keyboard.type('Longueuil')
  await expect(destination).toHaveValue('Longueuil')
  await page.keyboard.press('Escape')
  await expect(place).toBeFocused()
  await expect(page.locator('.tour-words')).toBeVisible()
})

/** The screen has been at rest long enough for anything due (the tour, what is new) to show, and has drawn it. */
const atRestAWhile = async (page: Page) => {
  await page.clock.fastForward(2000)
  await page.locator('body').evaluate((body) => {
    const view = body.ownerDocument.defaultView!
    return new Promise((drawn) => view.requestAnimationFrame(() => view.requestAnimationFrame(drawn)))
  })
}
const news = (page: Page) => page.getByRole('dialog', { name: /Nouveauté/ })

test('someone new hears of the trip planner from the tour, never as news @both', async ({ page }) => {
  await prepare(page, { tour: true, whatsNew: true, timers: true })
  await page.context().grantPermissions(['geolocation'])
  await page.context().setGeolocation({ latitude: 45.4574, longitude: -73.4645 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Autour de moi' }).click()
  const words = page.locator('.tour-words')
  await expect(words.getByRole('heading', { name: 'Ta station de référence' })).toBeVisible()
  await expect(words.locator('.tour-count')).toHaveText('1 / 4')
  await page.keyboard.press('Enter')
  await expect(words.getByRole('heading', { name: 'Changer d’endroit ou planifier un trajet' })).toBeVisible()
  await expect(words).toContainText('« Sur mon trajet »')
  // the light is on the place chip, which leads to both
  const chip = (await page.getByRole('button', { name: /Changer d’endroit/ }).boundingBox())!
  await expect
    .poll(async () => {
      const light = (await page.locator('.tour-light').boundingBox())!
      return light.x <= chip.x && light.x + light.width >= chip.x + chip.width && Math.abs(light.y - chip.y) < 10
    })
    .toBe(true)
  await page.keyboard.press('Enter')
  await expect(words.getByRole('heading', { name: 'Ton plein' })).toBeVisible()
  await page.keyboard.press('Enter')
  await words.getByRole('button', { name: 'Plus tard' }).click()
  await expect(words).toHaveCount(0)
  await atRestAWhile(page)
  await expect(news(page)).toHaveCount(0)
  await expect(words).toHaveCount(0)
})

test('someone who knew Jauge before is told of the trip planner once, and can try it from there @both', async ({
  page,
}) => {
  // they took the tour before the planner was there
  await page.addInitScript(() => {
    if (!localStorage.getItem('jauge.tour'))
      localStorage.setItem('jauge.tour', JSON.stringify(['prices', 'reference', 'fill', 'settings']))
  })
  await openWithPosition(page, { whatsNew: true, timers: true })
  await expect(news(page).getByRole('heading', { name: 'Le meilleur plein, sur ton trajet' })).toBeVisible()
  await expect(news(page).getByRole('button', { name: 'Essayer' })).toBeFocused()
  await expect(page.locator('.tour-words')).toHaveCount(0)
  await news(page).getByRole('button', { name: 'Essayer' }).click()
  await expect(news(page)).toHaveCount(0)
  const planner = page.getByRole('dialog', { name: 'Sur mon trajet' })
  await expect(planner).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(planner).toHaveCount(0)
  // it is kept as seen, and so is the tour's stop it stood for: neither shows, now or on the next visit
  await expect
    .poll(() => page.evaluate(() => [localStorage.getItem('jauge.whatsNew'), localStorage.getItem('jauge.tour')]))
    .toEqual(['["trip"]', '["prices","reference","fill","settings","trip"]'])
  await atRestAWhile(page)
  await expect(page.locator('.tour-words')).toHaveCount(0)
  await page.reload()
  await mapAtRest(page)
  await atRestAWhile(page)
  await expect(news(page)).toHaveCount(0)
  await expect(page.locator('.tour-words')).toHaveCount(0)
})

test('destination search finds civic addresses, postal codes, and boroughs and keeps local places on failure @both', async ({
  page,
}) => {
  await openWithPosition(page, { roads: true })
  const queries: string[] = []
  await page.route('https://geoegl.msp.gouv.qc.ca/apis/icherche/geocode**', (route) => {
    const url = new URL(route.request().url())
    const query = url.searchParams.get('q')!
    queries.push(query)
    if (query === 'Longueuil') return route.fulfill({ status: 503 })
    if (query === '5460 rue begin') {
      return route.fulfill({
        json: {
          maxScore: 41.4,
          features: [
            {
              index: 'adresses',
              properties: { nom: '5460 rue Bégin, Longueuil J3Y2P9' },
              bbox: [-73.439, 45.4733, -73.439, 45.4733],
            },
            {
              index: 'anciennes-adresses',
              properties: { nom: '5460 rue Bégin, Saint-Hubert J3Y2P9', renvoiNom: '5460 rue Bégin, Longueuil J3Y2P9' },
              bbox: [-73.439, 45.4733, -73.439, 45.4733],
            },
          ],
        },
      })
    }
    if (query === 'H2Y1C6') {
      return route.fulfill({
        json: {
          maxScore: 35,
          features: [
            { index: 'codes-postaux', properties: { nom: 'H2Y1C6' }, bbox: [-73.555, 45.504, -73.555, 45.504] },
          ],
        },
      })
    }
    return route.fulfill({ json: { maxScore: 0, features: [] } })
  })
  await page.route('https://photon.komoot.io/**', (route) => route.fulfill({ json: { features: [] } }))
  await page.getByRole('button', { name: /Changer d’endroit/ }).click()
  await page.getByRole('button', { name: 'Sur mon trajet' }).click()
  const planner = page.getByRole('dialog', { name: 'Sur mon trajet' })
  const field = planner.getByLabel('Destination', { exact: true })
  // Local boroughs like Saint-Hubert appear immediately without spaces/hyphens getting in the way.
  await field.fill('saint hubert')
  await expect(planner.getByRole('button', { name: /^Saint-Hubert,/ })).toBeVisible()
  // Civic addresses resolve via iCherche with the borough name preserved.
  await field.fill('5460 rue begin')
  await planner.getByRole('button', { name: '5460 rue Bégin, Saint-Hubert (Longueuil)' }).click()
  await expect(planner.getByText('Trouver un arrêt')).toBeEnabled()
  await planner.getByRole('button', { name: /Destination.*5460 rue Bégin.*Modifier/ }).click()
  // Full 6-character postal codes are located directly; 3-character areas show the sector hint.
  await field.fill('H2Y')
  await expect(planner.getByText(/Le code postal situe le secteur/)).toBeVisible()
  await field.fill('H2Y 1C6')
  await field.press('Enter')
  await planner.getByRole('button', { name: 'Code postal H2Y 1C6' }).click()
  expect(queries).toContain('H2Y1C6')
  await planner.getByRole('button', { name: /Destination.*Code postal H2Y 1C6.*Modifier/ }).click()
  await field.fill('Introuvable')
  await field.press('Enter')
  await expect(planner.getByText(/Aucun résultat au Québec/)).toBeVisible()
  await field.fill('Longueuil')
  await planner.getByRole('button', { name: /Rechercher.*Destination/ }).click()
  await expect(planner.getByText(/Recherche indisponible/)).toBeVisible()
  await planner.getByRole('button', { name: /^Longueuil,/ }).click()
  await planner.getByText('Trouver un arrêt').click()
  await expect(planner.getByText('Meilleur arrêt')).toBeVisible()
})

test('a detour limit alone suggests changing the detour, not the remaining range', async ({ page }) => {
  // Leave only the Esso that adds seven minutes to this trip.
  await openWithPosition(page, {
    roads: true,
    prices: (stations) => {
      for (const s of stations) if (!s.a.startsWith('3100 boul. Moise-Vincent')) delete s.p.R
    },
  })
  await page.getByRole('button', { name: /Changer d’endroit/ }).click()
  await page.getByRole('button', { name: 'Sur mon trajet' }).click()
  const planner = page.getByRole('dialog', { name: 'Sur mon trajet' })
  await planner.getByLabel('Destination', { exact: true }).fill('Longueuil')
  await planner.getByRole('button', { name: /^Longueuil,/ }).click()
  await planner.getByLabel('Détour maximal').selectOption('2')
  await planner.getByText('Trouver un arrêt').click()
  await expect(planner.getByRole('status')).toHaveText('Aucune station dans ces limites. Augmente le détour maximal.')
  await planner.getByLabel('Détour maximal').selectOption('10')
  await expect(planner.getByText('Meilleur arrêt')).toBeVisible()
})

test('the planner and city field stay still as suggestions change @both', async ({ page }) => {
  await openWithPosition(page)
  await page.getByRole('button', { name: /Changer d’endroit/ }).click()
  await page.getByRole('button', { name: 'Sur mon trajet' }).click()
  const planner = page.getByRole('dialog', { name: 'Sur mon trajet' })
  for (const label of ['Destination', 'Départ']) {
    if (label === 'Départ') await planner.getByRole('button', { name: /Départ.*Modifier/ }).click()
    const field = planner.getByLabel(label, { exact: true })
    await field.focus()
    const top = async () => [(await planner.boundingBox())!.y, (await field.boundingBox())!.y]
    const initial = await top()
    for (const value of ['L', 'Lo', 'Longueuil', 'Longueuilx', '']) {
      await field.fill(value)
      if (value === 'Lo') await expect(planner.getByRole('button', { name: /^Longueuil,/ })).toBeVisible()
      expect(await top()).toEqual(initial)
    }
  }
})

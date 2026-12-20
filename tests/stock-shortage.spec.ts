import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { ask, login } from './practice-day/setup'
import { day, password, practice, type Store } from './shortage-fixture'
import { openWorkspace } from './workspace'

type Decision = 'missing' | 'found'
const endpoint = '/api/closing/shortages'

async function enter(page: Page, url: string, username: string) {
  await page.goto(url)
  await login(page, { username, password })
  await openWorkspace(page, 'Night close')
}

async function submitShortCount(page: Page, store: Store, url: string, actual = 1) {
  await enter(page, url, 'cashier')
  await page.getByLabel('bakery count for batch 1').fill('3')
  await page.getByLabel('outlet count for batch 1').fill(String(actual))
  await page.getByLabel('Counted cash').fill('300')
  await expect(page.getByText('Short ' + (2 - actual))).toBeVisible()
  await button(page, 'Submit for second sign-off').click()
  const panel = page.getByRole('region', { name: 'Stock shortages' })
  await expect(panel.getByRole('article', { name: 'Shortage #1' })).toBeVisible()
  await expect(button(page, 'Mark found')).toHaveCount(0)
  await expect(button(page, 'Confirm missing')).toHaveCount(0)
  const result = await page.request.put(url + endpoint, {
    data: { number: 1, operationId: randomUUID(), decision: 'found', reason: 'Checked shelf' },
  })
  expect(result.status()).toBe(403)
  expect((await store.stock.read()).bread).toMatchObject({ bakery: 3, outlet: actual })
}

async function review(owner: Page, store: Store, decision: Decision) {
  await button(owner, 'Sign off close').click()
  await expect(owner.getByText(/Signed by owner/)).toBeVisible()
  if (decision === 'missing') await ask(owner, 'Confirm shortage #1 as missing')
  else await button(owner, 'Mark found').click()
  const confirm = button(owner, decision === 'missing' ? 'Confirm stock loss' : 'Confirm found stock')
  await expect(confirm).toBeDisabled()
  const reason = decision === 'missing' ? 'Second count confirms one missing loaf' : 'Located behind the display'
  await owner.getByLabel('Review reason').fill(reason)
  await expect(confirm).toBeEnabled()
  expect(await owner.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  expect(await store.shortages.list()).toMatchObject([{ status: 'pending', quantity: 1, location: 'outlet' }])
  expect((await store.stock.read()).bread.outlet).toBe(1)
  return { confirm, reason }
}

async function retryDecision(owner: Page, store: Store, decision: Decision) {
  const { confirm, reason } = await review(owner, store, decision)
  const attempts: string[] = []
  await owner.route('**' + endpoint, async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    attempts.push(route.request().postDataJSON().operationId)
    if (attempts.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBeTruthy()
    await route.abort()
  })
  await confirm.click()
  await button(owner, 'Retry decision').click()
  await owner.getByText('Resolved shortages (1)').click()
  await expect(owner.getByText(reason)).toBeVisible()
  expect(attempts).toEqual([expect.any(String), attempts[0]])
  expect(await store.shortages.list()).toMatchObject([{ status: decision, reason, decidedBy: 'owner' }])
  expect((await store.stock.read()).bread.outlet).toBe(decision === 'missing' ? 1 : 2)
  expect((await store.closing.saved(day))?.input.counts[1].outlet).toBe(1)
}

for (const decision of ['missing', 'found'] as const) {
  test('owner reviews a shortage as ' + decision + ' after cashier sign-off request', async ({ browser, page }) => {
    await practice(browser, decision === 'missing', async (owner, store, url) => {
      await owner.setViewportSize({ width: 375, height: 740 })
      await submitShortCount(page, store, url)
      await enter(owner, url, 'owner')
      await retryDecision(owner, store, decision)
      await page.reload()
      const stock = decision === 'missing' ? '4 available · 1 outlet · 3 bakery' : '5 available · 2 outlet · 3 bakery'
      await expect(button(page, 'Add Sourdough Loaf')).toContainText(stock)
    })
  })
}

async function findOne(owner: Page) {
  await expect(button(owner, 'Mark found')).toBeVisible()
  await ask(owner, 'Mark 3 units of shortage #1 as found because Shelf check')
  await expect(owner.getByText(/Units found exceed/)).toBeVisible()
  await ask(owner, 'Mark 1 unit of shortage #1 as found because Shelf check')
  const units = owner.getByLabel('Units found')
  await expect(units).toBeFocused()
  await expect(units).toHaveValue('1')
  await expect(owner.getByLabel('Review reason')).toHaveValue('Shelf check')
  await units.fill('3')
  await owner.getByLabel('Review reason').fill('Found one behind the display')
  const confirm = button(owner, 'Confirm found stock')
  await expect(confirm).toBeDisabled()
  await units.fill('1')
  await expect(owner.getByText(/Keep 1 on hold/)).toBeVisible()
  await confirm.click()
  await expect(owner.getByText('Remaining from shortage #1')).toBeVisible()
}

test('an open owner screen sees a new shortage and can release only the unit found', async ({ browser, page }) => {
  await practice(browser, true, async (owner, store, url) => {
    await enter(owner, url, 'owner')
    await ask(owner, 'Show stock shortages')
    await expect(owner.getByText('No stock shortages awaiting review.')).toBeVisible()
    await submitShortCount(page, store, url, 0)
    await findOne(owner)
    await expect(page.getByText('Remaining from shortage #1')).toBeVisible()
    expect((await store.stock.read()).bread.outlet).toBe(1)
  })
})

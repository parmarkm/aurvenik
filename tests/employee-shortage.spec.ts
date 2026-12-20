import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { receiveBreadIngredients } from './bakery-store'
import { button } from './batch-fixture'
import { employeePractice, field, owner, switchToBarista, type Team } from './employee-fixture'
import { ask } from './practice-day/setup'
import { openWorkspace } from './workspace'

type Store = Team['store']
const endpoint = '/api/closing/shortages'
const reason = 'Found one behind the rack'
const report = (page: Page, number: number) => page.getByRole('article', { name: 'Shortage #' + number, exact: true })

async function assign({ store, mapping }: Team) {
  const password = randomUUID()
  const directory = await store.directory.read()
  await store.directory.save({
    username: 'chef', role: 'executive-chef', active: true, password,
    operationId: randomUUID(), revision: directory.revision,
  }, owner)
  const book = await store.workforce.read()
  const stamp = { directoryRevision: book.directory.revision, companyId: book.company!.id }
  await store.workforce.save({
    ...stamp, id: randomUUID(), revision: book.revision, change: { kind: 'mapping', mapping },
  }, owner)
  await store.workforce.save({
    ...stamp, id: randomUUID(), revision: book.revision + 1, change: { kind: 'employee', employee: {
      code: 'E07', name: 'Sample Chef', job: 'Executive Chef', active: true, username: 'chef', duties: ['bakeryReview'],
    } },
  }, owner)
  return password
}

async function shortCount(store: Store) {
  await receiveBreadIngredients(store)
  await store.closing.saveSettings({ cutoff: '00:00', secondSigner: owner })
  const manufactured = (await store.closing.view(false)).preview.day
  const { number } = await store.batches.save({
    operationId: randomUUID(), productId: 'bread', menuRevision: 0, recipeRevision: 1,
    quantity: 10, manufactured, days: 7,
  })
  await store.batches.complete(number, 10)
  await store.batches.dispatch(number, { operationId: randomUUID(), quantity: 7 })
  await store.batches.receive(number, { operationId: randomUUID(), quantity: 7 })
  const { day, version, cash } = (await store.closing.view(false)).preview
  const counts = { [number]: { bakery: 1, outlet: 6 } }
  const close = await store.closing.submit({ id: randomUUID(), day, version, cash, counts }, 'sam')
  const rows = await store.shortages.list()
  const bakery = rows.find(row => row.location === 'bakery')!
  const outlet = rows.find(row => row.location === 'outlet')!
  return { close, bakery, outlet }
}

async function signIn(page: Page, password: string) {
  await button(page, 'Switch account').click()
  await page.getByRole('combobox', { name: 'Account', exact: true }).selectOption('chef')
  await field(page, 'Password').fill(password)
  await button(page, 'Switch and continue').click()
  await expect(page.getByTitle('chef · Executive Chef')).toBeVisible()
  await openWorkspace(page, 'Stock shortages')
  await expect(page.getByRole('heading', { name: 'Shortage review' })).toBeVisible()
  await expect(field(page, 'Counted cash')).toHaveCount(0)
  await expect(page.getByText('Close settings')).toHaveCount(0)
}

async function deny(page: Page, number: number) {
  await field(page, 'Shortage instructions').fill('Review shortage ' + number)
  await button(page, 'Review request').click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Shortage #' + number + ' is unavailable.')
  await expect(page.getByRole('article')).toHaveCount(0)
  const result = await page.request.put(new URL(endpoint, page.url()).href, {
    data: { number, decision: 'found', operationId: randomUUID(), reason },
  })
  expect(result.status()).toBe(403)
  return result.json()
}

async function restrict(page: Page, bakery: number, outlet: number) {
  await expect(report(page, bakery)).toBeVisible()
  await expect(report(page, outlet)).toHaveCount(0)
  const base = new URL('/api/closing', page.url()).href
  expect(await (await page.request.get(base + '/shortages')).json()).toMatchObject([{ number: bakery }])
  expect((await page.request.get(base)).status()).toBe(403)
  for (const path of ['/submit', '/sign', '/settings']) {
    expect((await page.request.put(base + path, { data: {} })).status()).toBe(403)
  }
  await button(page, 'Shortage prompt').click()
  const denied = await deny(page, outlet)
  expect(await deny(page, 999)).toEqual(denied)
  await openWorkspace(page, 'Dashboard')
  const review = button(page, 'Review stock shortages')
  await expect(page.getByText(/Stock shortages · 2 units awaiting review/)).toBeVisible()
  await expect(button(page, 'Open night close')).toHaveCount(0)
  await review.click()
  await expect(report(page, bakery)).toBeVisible()
  await expect(report(page, outlet)).toHaveCount(0)
}

async function recover(page: Page, store: Store, number: number) {
  await ask(page, 'Review shortage ' + number)
  await expect(report(page, number)).toBeVisible()
  await button(page, 'Mark found').click()
  await field(page, 'Units found').fill('1')
  await expect(button(page, 'Confirm found stock')).toBeDisabled()
  await page.getByRole('textbox', { name: 'Review reason', exact: true }).fill(reason)
  expect((await store.shortages.list()).every(row => row.status === 'pending')).toBe(true)
  const attempts: string[] = []
  await page.route('**' + endpoint, async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    attempts.push(route.request().postDataJSON().operationId)
    if (attempts.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort()
  })
  await button(page, 'Confirm found stock').click()
  await button(page, 'Retry decision').click()
  await expect(report(page, number)).toContainText('Reviewed by chef')
  await expect(report(page, number).getByText(reason)).toBeVisible()
  expect(attempts).toEqual([expect.any(String), attempts[0]])
}

async function discardDraft(page: Page, { store, barista }: Team, number: number) {
  await ask(page, 'Confirm shortage #' + number + ' as missing because Second count')
  await expect(page.getByRole('textbox', { name: 'Review reason', exact: true })).toHaveValue('Second count')
  await expect(button(page, 'Confirm stock loss')).toBeEnabled()
  const before = await store.shortages.list()
  await switchToBarista(page, barista)
  await expect(button(page, 'Confirm stock loss')).toHaveCount(0)
  await openWorkspace(page, 'Night close')
  await expect(report(page, number)).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Review reason', exact: true })).toHaveCount(0)
  await expect(button(page, 'Mark found')).toHaveCount(0)
  expect(await store.shortages.list()).toEqual(before)
}

test('EMP-006,007 Executive Chef reviews bakery shortages without outlet or cash access', async ({ page }) => {
  await employeePractice(page, async team => {
    const { store } = team
    const { close, bakery, outlet } = await shortCount(store)
    const cash: string[] = []
    page.on('request', req => { if (new URL(req.url()).pathname === '/api/closing') cash.push(req.url()) })
    await signIn(page, await assign(team))
    await restrict(page, bakery.number, outlet.number)
    await recover(page, store, bakery.number)
    const rows = await store.shortages.list()
    expect(rows).toHaveLength(3)
    expect(rows).toContainEqual(outlet)
    expect(rows.find(row => row.number === bakery.number)).toMatchObject({
      decidedBy: 'chef', foundQuantity: 1, status: 'found', reason,
    })
    const rest = rows.find(row => row.fromShortage === bakery.number)!
    expect(rest).toMatchObject({ quantity: 1, location: 'bakery', status: 'pending' })
    expect(await store.closing.saved(close.input.day)).toEqual(close)
    expect(cash).toEqual([])
    await discardDraft(page, team, rest.number)
  })
})

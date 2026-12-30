import { approveRecipe } from './cleared-sale'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { openStore } from '../server/store'
import { preparePracticeStock } from '../server/store/practiceStock'
import { defaultSettings } from '../shared/settings'
import type { CompanyInput } from '../shared/company'
import { button } from './batch-fixture'
import { buildSignedInApp } from './fixture-app'
import { openWorkspace } from './workspace'

type Store = Awaited<ReturnType<typeof openStore>>
const businessName = 'Nu’Ark Café'
const legalName = 'Example Foods Private Limited'

async function runCounter<T>(page: Page, dir: string, exercise: (store: Store) => Promise<T>) {
  const store = await openStore(dir, () => new Date('2026-12-19T10:00:00Z'), true)
  const app = buildSignedInApp(store)
  try {
    await approveRecipe(store, 'coffee')
    await preparePracticeStock(store)
    await app.register(fastifyStatic, { root: resolve('dist') })
    const url = await app.listen({ host: '127.0.0.1', port: 0 })
    await page.goto(url)
    await expect(button(page, 'Add Cappuccino')).toBeVisible()
    return await exercise(store)
  } finally {
    await page.goto('about:blank')
    await app.close()
    await store.close()
  }
}

async function charge(page: Page) {
  await button(page, 'Add Cappuccino').click()
  await button(page, 'Add Cappuccino').click()
  await button(page, 'Add Sourdough Loaf').click()
  await button(page, 'Decrease Cappuccino').click()
  await button(page, 'Charge').click()
  await expect(page.getByRole('dialog')).toContainText('₹180')
  await button(page, 'Confirm cash').click()
}

async function printedReceipt(page: Page, number: string) {
  const ticket = page.locator('[data-print-ticket]')
  await expect(ticket).toContainText(businessName)
  await expect(ticket).toContainText('Demo receipt #' + number)
  await expect(ticket).toContainText('₹180')
  await expect(ticket).not.toContainText(legalName)
  await page.evaluate(() => {
    delete document.documentElement.dataset.printed
    window.print = () => {
      document.documentElement.dataset.printed = document.querySelector('[data-print-ticket]')?.textContent ?? ''
    }
  })
  await button(page, 'Print receipt').click()
  await expect(page.locator('html')).toHaveAttribute('data-printed', await ticket.textContent() ?? '')
  return ticket.innerText()
}

async function firstSale(page: Page, store: Store) {
  expect(await store.company.read()).toBeNull()
  expect((await store.today()).count).toBe(0)
  await store.settings.write('general', { ...defaultSettings.general, businessName })
  await page.route('**/api/checkout', async route => {
    await expect(await route.fetch()).toBeOK()
    await route.abort()
  }, { times: 1 })
  await charge(page)
  await button(page, 'Retry checkout').click()
  const ticket = await printedReceipt(page, '0001')
  await button(page, 'New order').click()
  const summary = await store.today()
  expect(summary).toMatchObject({ count: 1, total: 18000 })
  return { ticket, summary }
}

async function createCompany(page: Page) {
  const data: CompanyInput = { id: randomUUID(), expected: null, legalName, companyType: 'private-limited' }
  await expect(await page.request.put(new URL('/api/company', page.url()).href, { data })).toBeOK()
}

async function verifyReprint(page: Page, ticket: string) {
  await openWorkspace(page, 'Sales')
  await expect(page.getByTestId('daily-total')).toHaveText('₹180')
  await page.getByRole('button', { name: /#0001/ }).click()
  expect(await printedReceipt(page, '0001')).toEqual(ticket)
  await button(page, 'Done').click()
  await button(page, 'Point of sale').click()
}

test('ORG-001 keeps a retried sale and branded reprint intact after company setup and restart', async ({ page }) => {
  test.setTimeout(90_000)
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-company-'))
  try {
    const first = await runCounter(page, dir, async store => {
      const sale = await firstSale(page, store)
      await createCompany(page)
      return sale
    })
    await runCounter(page, dir, async store => {
      expect(await store.company.read()).toMatchObject({ legalName })
      await verifyReprint(page, first.ticket)
      expect(await store.today()).toEqual(first.summary)
      await charge(page)
      await printedReceipt(page, '0002')
      const closing = await store.today()
      expect(closing).toMatchObject({ count: 2, total: 36000 })
      expect(closing.sales[1]).toEqual(first.summary.sales[0])
    })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

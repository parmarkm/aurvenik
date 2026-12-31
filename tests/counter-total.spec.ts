import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { rulesFor } from '../shared/posBilling'
import type { openStore } from '../server/store'
import { button } from './batch-fixture'
import { compare, fits, practice } from './billing-ui'
import { billingOwner } from './billingFixture'
import { switchToBarista } from './employee-fixture'
import { ask } from './practice-day/setup'
import { price, testDiscount } from './total-fixture'

type Store = Awaited<ReturnType<typeof openStore>>
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Bill breakdown' })
const manual = (page: Page) => button(page, 'Review total').press('Enter')
const close = (page: Page) => button(page, 'Back to basket').press('Enter')
const path = '**/api/checkout/total'

async function approve(store: Store, companyId: string, siteId: string) {
  const pos = store.posBilling
  const view = await pos.read(billingOwner)
  const items = ['coffee', 'bread'].map(productId => ({ productId, ruleId: rulesFor(view, siteId, productId)[0].id }))
  const config = { items, siteId, supplierAddress: 'Test Street', fssai: '12345678901234' }
  const draft = { id: randomUUID(), revision: view.revision, companyId, config }
  const { proof } = await pos.preview(draft, billingOwner)
  await pos.save({ ...draft, proof }, billingOwner)
}

function observe(page: Page) {
  const reads: string[] = [], other: string[] = []
  page.on('request', request => {
    const url = new URL(request.url()).pathname
    if (url === '/api/checkout/total') reads.push(request.postData()!)
    if (url.endsWith('/claim') || ['/api/assistant/order', '/api/checkout', '/api/checkout/validate'].includes(url)) other.push(url)
  })
  return { reads, other }
}

async function add(page: Page, name: string) {
  await button(page, 'Add ' + name).click()
  await expect(button(page, 'Remove ' + name)).toBeEnabled()
}

async function coffeeAndBread(page: Page) {
  await add(page, 'Cappuccino')
  await add(page, 'Sourdough Loaf')
}

async function capture(page: Page, name: string) {
  await fits(page)
  await test.info().attach(name, { body: await dialog(page).screenshot({ path: test.info().outputPath(name + '.png') }), contentType: 'image/png' })
}

test('OB-03A-01/04 · offline walk-in, keyboard prompt and button agree, no unscheduled read on Charge', async ({ page }) => {
  await practice(page, async ({ store }) => {
    const { reads, other } = observe(page)
    await expect(button(page, 'Review total')).toHaveCount(0)
    await coffeeAndBread(page)
    await page.screenshot({ path: test.info().outputPath('desktop-cart.png') })
    await manual(page)
    await compare(page, ['GST unavailable', '₹180.00', 'Sourdough Loaf'], dialog(page))
    const first = await dialog(page).innerText()
    await capture(page, 'Walk-in')
    await page.keyboard.press('Escape')
    await ask(page, 'Explain this bill.')
    await expect(dialog(page)).toContainText('₹180.00')
    expect(await dialog(page).innerText()).toBe(first)
    await close(page)
    expect(reads).toEqual([reads[0], reads[0]])
    expect(other).toEqual([])
    expect((await store.today()).count).toBe(0)
    await button(page, 'Charge').click()
    await button(page, 'Confirm cash').click()
    await expect(page.getByRole('dialog')).toContainText('Payment complete')
    expect(reads).toHaveLength(2)
    expect(await store.today()).toMatchObject({ count: 1, total: 18000 })
  })
})

async function openMobileCart(page: Page) {
  const cart = page.getByRole('button', { name: /View order/ })
  if (await cart.isVisible()) await cart.click()
  await fits(page)
  await page.screenshot({ path: test.info().outputPath('mobile-cart.png') })
}

test('OB-03A-02/04 · Barista checks savings and GST on mobile, then sees the same lines manually', async ({ page }) => {
  await practice(page, async ({ store, cafe, company, barista }) => {
    await price(store, 'coffee', 105000)
    await price(store, 'bread', 10500)
    await approve(store, company.id, cafe.id)
    await switchToBarista(page, barista)
    await coffeeAndBread(page)
    const { reads, other } = observe(page)
    await page.setViewportSize({ width: 375, height: 740 })
    await ask(page, 'Show the GST breakdown.')
    await compare(page, ['₹1,050.00', 'Excluded', '₹136.50', '₹870.00', 'CGST', 'SGST', '₹24.25', '₹1,018.50'], dialog(page))
    const first = await dialog(page).innerText()
    await capture(page, 'GST on mobile')
    await close(page)
    await openMobileCart(page)
    await manual(page)
    await expect(dialog(page)).toContainText('₹1,018.50')
    expect(await dialog(page).innerText()).toBe(first)
    await close(page)
    expect(reads).toEqual([reads[0], reads[0]])
    expect(other).toEqual([])
    expect((await store.today()).count).toBe(0)
  }, true, false, testDiscount)
})

async function cancelPending(page: Page) {
  let release!: () => void
  const delayed = new Promise<void>(resolve => { release = resolve })
  await page.route(path, async route => {
    const response = await route.fetch()
    await delayed
    await route.fulfill({ response })
  }, { times: 1 })
  await manual(page)
  await expect(dialog(page).getByRole('status')).toBeVisible()
  await close(page)
  await button(page, 'Increase Cappuccino').click()
  const late = page.waitForResponse(path)
  release()
  await late
  await expect(dialog(page)).toHaveCount(0)
}

test('OB-03A-03/04 · blocked tax, cancellation during a read, missed response and manual recovery', async ({ page }) => {
  await practice(page, async ({ store, cafe, company }) => {
    await approve(store, company.id, cafe.id)
    await add(page, 'Iced Latte')
    const { other } = observe(page)
    await ask(page, 'Explain this bill.')
    await expect(dialog(page).getByRole('alert')).toContainText('Owner')
    await close(page)
    await manual(page)
    await expect(dialog(page).getByRole('alert')).toContainText('Owner')
    await close(page)
    await button(page, 'Remove Iced Latte').click()
    await add(page, 'Cappuccino')
    await cancelPending(page)
    await page.route(path, route => route.abort(), { times: 1 })
    await manual(page)
    await expect(dialog(page).getByRole('alert')).toContainText('Could not check')
    await button(page, 'Try again').click()
    await compare(page, ['2 × Cappuccino', '₹240.00', '5% GST'], dialog(page))
    await close(page)
    expect(other).toEqual([])
    expect((await store.today()).count).toBe(0)
  })
})

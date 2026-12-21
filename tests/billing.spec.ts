import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { buyer, choice, compare, fits, main, practice, preview, review, saved } from './billing-ui'
import { askOwner } from './company-fixture'
import { field, switchToBarista } from './employee-fixture'

const expected = [
  'Tax invoice', 'TI/2026/000001', '21 Dec 2026', 'Example Foods Private Limited', 'Ground floor', '27ABCDE1234F1Z5',
  'Example Buyer', 'Market Lane', '29ABCDE1234F1Z5', 'Delivery', 'Karnataka (29)', 'HSN 1905', 'Sourdough Loaf',
  '2 × ₹60.00', 'Discount ₹20.00', 'Base ₹100.00', 'IGST ₹5.00', '₹105.00', 'On account', '4 Jan 2027',
]

async function wholesale(page: Page) {
  await askOwner(page, 'Prepare this wholesale invoice')
  await expect(choice(page, 'Market')).toHaveValue('wholesale')
  await expect(choice(page, 'Payment terms')).toHaveValue('credit')
  await buyer(page)
  await choice(page, 'Product 1').selectOption('bread')
  await field(page, 'Quantity 1').fill('2')
  await choice(page, 'Price basis 1').selectOption('exclusive')
  await choice(page, 'Place state 1').selectOption('29')
  await field(page, 'Line discount 1 (₹)').fill('20')
  await fits(page)
  await review(page)
  await compare(page, expected)
  await expect(preview(page)).toContainText('Approval pending')
  await expect(button(page, 'Print invoice')).toHaveCount(0)
}

async function interruptApproval(page: Page) {
  const ids: string[] = []
  const path = '**/api/company/billing'
  await page.route(path, async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    ids.push(route.request().postDataJSON().id)
    if (ids.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort('connectionreset')
  })
  await button(page, 'Confirm changes').click()
  await button(page, 'Retry approval').click()
  await saved(page, 2)
  expect(ids[0]).toBeTruthy()
  expect(ids).toEqual([ids[0], ids[0]])
  await page.unroute(path)
}

async function print(page: Page, thermal: boolean, count: number) {
  const paper = page.locator(thermal ? '[data-print-ticket]' : '[data-print-invoice]')
  await compare(page, expected, paper)
  await paper.press('End')
  await expect(paper.locator('footer')).toBeInViewport()
  await button(page, thermal ? 'Print receipt' : 'Print invoice').click()
  await expect(page.locator('html')).toHaveAttribute('data-prints', String(count))
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('#root')).toBeHidden()
  await expect(page.getByRole('button')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCSS('overflow', 'visible')
  await expect(paper).toContainText('Aurvenik by Auregrain')
  await expect(paper).not.toContainText('Later footer')
  if (thermal) expect(await paper.evaluate(el => el.getBoundingClientRect().width)).toBeLessThanOrEqual(273)
  await page.emulateMedia({ media: 'screen' })
}

async function reprint(page: Page) {
  await page.evaluate(() => {
    let count = 0
    window.print = () => { document.documentElement.dataset.prints = String(++count) }
  })
  await askOwner(page, 'Reprint billing document 2')
  await expect(main(page)).not.toContainText('Example Buyer')
  await button(page, 'View document B2').click()
  await expect(page.locator('html')).not.toHaveAttribute('data-prints')
  await print(page, false, 1)
  await button(page, 'View receipt').click()
  await print(page, true, 2)
  await button(page, 'Done').click()
  await askOwner(page, 'Show customer receivables')
  await expect(main(page)).toContainText('Outstanding ₹105.00')
}

test('SAL-02–06,10 · interstate approval, lost reply, A4 and thermal copies, receivables and access loss', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 790 })
  await practice(page, async ({ read, store, barista }) => {
    await wholesale(page)
    await interruptApproval(page)
    const before = await read()
    expect(before.revision).toBe(2)
    expect(JSON.stringify(before)).not.toContain('Example Buyer')
    expect((await store.today()).total).toBe(0)
    await store.settings.write('receipt', { showContact: true, footer: 'Later footer' })
    const journal = await store.books.books()
    await reprint(page)
    expect(await store.books.books()).toEqual(journal)
    expect(await read()).toEqual(before)
    await button(page, 'View document B2').click()
    await expect(page.getByRole('dialog')).toContainText('Example Buyer')
    await switchToBarista(page, barista)
    await expect(page.locator('[data-print-invoice]')).toHaveCount(0)
    await expect(page.getByText('Example Buyer')).toHaveCount(0)
  })
})

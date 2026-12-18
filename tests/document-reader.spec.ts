import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { openWorkspace } from './workspace'

async function example(page: Page) {
  const sample = await page.context().newPage()
  await sample.setViewportSize({ width: 1300, height: 520 })
  await sample.setContent('<pre style="font:36px/1.8 Arial;margin:50px">Supplier: City Mill\nInvoice: INV-101\nDate: 2025-01-01\nWheat flour 2 kg 100.00</pre>')
  const pdf = await sample.pdf({ width: '1300px', height: '520px' })
  const png = await sample.screenshot()
  await sample.close()
  return { pdf, png }
}

async function monitorRequests(page: Page) {
  const uploads: string[] = []
  const origin = new URL(page.url()).origin
  await page.route('**/*', route => {
    const req = route.request()
    if (req.method() !== 'GET' || !req.url().startsWith(origin + '/')) {
      uploads.push(req.url())
      return route.abort()
    }
    return route.continue()
  })
  return uploads
}

test('a real PDF and photo stay on the device and prefill an editable invoice without receiving stock', async ({ page }) => {
  test.setTimeout(60_000)
  const { pdf, png } = await example(page)
  await page.goto('/')
  await openWorkspace(page, 'Inventory management')
  await button(page, 'Purchase bills').click()
  await button(page, 'Read invoice').click()
  const uploads = await monitorRequests(page)
  const input = page.getByLabel('Upload purchase document')
  for (const file of [{ name: 'sample.pdf', mimeType: 'application/pdf', buffer: pdf },
    { name: 'sample.png', mimeType: 'image/png', buffer: png }]) {
    await input.setInputFiles(file)
    await expect(page.getByText(file.name)).toBeVisible()
    await expect(page.getByLabel('Extracted details')).toContainText('1 matched line', { timeout: 20000 })
    await expect(page.getByLabel('Document text')).toHaveValue(/City Mill/)
  }
  await button(page, 'Open editable draft').click()
  await expect(page.getByLabel('Invoice number')).toHaveValue('INV-101')
  await expect(page.getByLabel('Quantity 1')).toHaveValue('2000')
  await button(page, 'Cancel').click()
  expect(uploads).toEqual([])
})

test('all four practice PDFs match the catalogue and offer the same quantities for review', async ({ page }) => {
  test.setTimeout(60_000)
  await page.goto('/')
  await openWorkspace(page, 'Inventory management')
  await button(page, 'Purchasing').click()
  await button(page, 'Read document').click()
  const uploads = await monitorRequests(page)
  const preview = page.getByLabel('Extracted details')
  const references = { indent: 'IND-TEST', quote: 'CM-Q100', order: 'PO-TEST', invoice: 'CM-TEST' }
  for (const [kind, reference] of Object.entries(references)) {
    await page.getByRole('combobox', { name: 'Document type' }).selectOption(kind)
    await page.getByLabel('Upload purchase document').setInputFiles('docs/10-modules/09-purchasing/examples/' + kind + '.pdf')
    await expect(preview).toContainText(reference, { timeout: 12000 })
    await expect(preview).toContainText('Wheat flour · 2,000 g')
    await expect(preview).toContainText('Bread bag · 20 units')
    if (kind !== 'indent') await expect(preview).toContainText('₹260')
  }
  await button(page, 'Cancel').click()
  expect(uploads).toEqual([])
})

import { expect, test, type Locator, type Page } from '@playwright/test'
import type { Sale } from '../shared/contracts'
import { button } from './batch-fixture'
import { openWorkspace } from './workspace'

const receipt: Sale = {
  operationId: 'c32258e3-09b3-4a65-bb32-490d685f67f1',
  number: 32, service: 'Takeaway', createdAt: '2026-12-21T04:30:00Z', total: 12000,
  lines: [{ name: 'Cappuccino', productId: 'coffee', quantity: 1, price: 12000 }],
  receiptInfo: { businessName: 'Example Café', address: '', phone: '', footer: 'Approved footer' },
  fiscal: {
    number: 'TI/2026/000023', kind: 'invoice', date: '2026-12-21', policyRevision: 2,
    legalName: 'Example Foods Private Limited', location: 'CAF · Ground floor', stateCode: '27',
    gstin: '27ABCDE1234F1Z5', supplierAddress: 'Market Street', fssai: '12345678901234',
    base: 11429, tax: { cgst: 286, sgst: 285, utgst: 0, igst: 0, cess: 0 },
    lines: [{
      productId: 'coffee', code: '996331', supply: 'restaurant', treatment: 'taxable',
      gstBps: 500, cessBps: 0, base: 11429,
    }],
  },
}

async function protect(page: Page) {
  const unexpected: string[] = []
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (path.startsWith('/api/company/') || path === '/api/checkout') unexpected.push(path)
  })
  await page.addInitScript(() => {
    let count = 0
    window.print = () => { document.documentElement.dataset.prints = String(++count) }
  })
  await page.setViewportSize({ width: 320, height: 640 })
  return unexpected
}

async function checkSnapshot(page: Page, paper: Locator) {
  for (const fact of ['Practice only', 'Tax invoice', 'TI/2026/000023', '21 Dec 2026', '#0032',
    'Example Café', 'Example Foods Private Limited', 'Market Street', 'GSTIN 27ABCDE1234F1Z5',
    'FSSAI 12345678901234', 'Maharashtra (27)', 'Cappuccino', 'SAC 996331', 'GST 5.00%',
    'Base ₹114.29', 'Paid in cash', '₹120.00', 'Approved footer']) {
    await expect(paper).toContainText(fact)
  }
  await expect(paper.locator('dt')).toHaveText(['Value before tax', 'CGST', 'SGST'])
  await expect(paper.locator('dd')).toHaveText(['₹114.29', '₹2.86', '₹2.85'])
  await expect(paper).not.toContainText(/IGST|Cess|UTGST|Rule #/)
  const dialog = page.getByRole('dialog')
  expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
}

test('POS-05 · both reprints use the public snapshot without checkout or Books access', async ({ page }) => {
  const unexpected = await protect(page)
  const data = { day: '2026-12-21', count: 1, total: receipt.total, sales: [receipt] }
  await page.route('**/api/sales/today', route => route.fulfill({ json: data }))
  await page.goto('/')
  await openWorkspace(page, 'Sales')
  await page.getByRole('button', { name: /#0032/ }).click()
  await checkSnapshot(page, page.locator('[data-print-ticket]'))
  await expect(page.locator('html')).not.toHaveAttribute('data-prints')
  await button(page, 'Print receipt').click()
  await expect(page.locator('html')).toHaveAttribute('data-prints', '1')
  await button(page, 'View invoice').click()
  await checkSnapshot(page, page.locator('[data-print-invoice]'))
  await button(page, 'Print invoice').click()
  await expect(page.locator('html')).toHaveAttribute('data-prints', '2')
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('#root')).toBeHidden()
  await expect(page.getByRole('button')).toHaveCount(0)
  await expect(page.locator('[data-print-invoice]')).toContainText('TI/2026/000023')
  expect(unexpected).toEqual([])
})

function exempt(): Sale {
  return {
    ...receipt, lines: [{ name: 'Loaf', productId: 'bread', quantity: 2, price: 6000 }],
    fiscal: {
      ...receipt.fiscal!, kind: 'supply', number: 'BS/2026/000001', fssai: '', base: 12000,
      tax: { cgst: 0, sgst: 0, utgst: 0, igst: 0, cess: 0 },
      lines: [{
        productId: 'bread', supply: 'goods', code: '1905', treatment: 'exempt',
        gstBps: 0, cessBps: 0, base: 12000,
      }],
    },
  }
}

test('POS-05 · a receipt prompt preserves the bill of supply and waits for human printing', async ({ page }) => {
  const unexpected = await protect(page)
  await page.route('**/api/status', route => route.fulfill({ json: { assistant: true } }))
  await page.route('**/api/assistant', route => route.fulfill({
    json: { day: '2026-12-21', total: receipt.total, count: 1, receipt: exempt() },
  }))
  await page.goto('/')
  await button(page, 'Ask AI').click()
  await page.getByLabel('AI request').fill('Print receipt #0032')
  await button(page, 'Ask').click()
  for (const layout of ['ticket', 'invoice']) {
    if (layout === 'invoice') await button(page, 'View invoice').click()
    const paper = page.locator('[data-print-' + layout + ']')
    await expect(paper).toContainText('Bill of supply')
    await expect(paper).toContainText('BS/2026/000001')
    await expect(paper).toContainText('HSN 1905 · Exempt')
    await expect(paper).not.toContainText(/FSSAI|CGST|SGST|IGST|Tax invoice/)
    await expect(paper.locator('dd')).toHaveText(['₹120.00'])
  }
  await expect(page.locator('html')).not.toHaveAttribute('data-prints')
  expect(unexpected).toEqual([])
})

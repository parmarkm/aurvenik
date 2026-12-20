import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner } from './company-fixture'
import { field, owner, switchToBarista, type Team } from './employee-fixture'
import {
  book, choice, code, confirm, delivery, dialog, endpoint, retry, review, siteStock, supplier, supplyPractice,
} from './supply-fixture'

const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const original = { name: 'DN-1.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }
const whole = { remaining: 10_000_000, available: 10_000_000 }

async function priceBaseline(page: Page, team: Team) {
  await siteStock(page, team.mapping.bakeryId)
  await button(page, 'Purchase defaults').click()
  await choice(page, 'Material').selectOption(code)
  await field(page, 'Grade').fill('Standard')
  await field(page, 'Condition').fill('Dry')
  await field(page, 'Pack size').fill('1 kg')
  await field(page, 'Pack price').fill('100')
  await field(page, 'Tax (%)').fill('12')
  await review(page)
  await confirm(page, 'Purchase defaults')
}

async function receive(page: Page, team: Team) {
  await delivery(page, 'DN-1', '10 kg')
  await field(page, 'Damaged quantity').fill('100 g')
  await field(page, 'Reason').fill('Torn bag rejected')
  await field(page, 'Attach evidence').setInputFiles(original)
  await review(page)
  await expect(dialog(page)).toContainText(original.name)
  expect((await book(team)).lots).toHaveLength(0)
  await retry(page, 'Receive delivery')
  const { entries, lots } = await book(team)
  expect(entries).toHaveLength(2)
  expect(entries[1]).toMatchObject({
    actor: owner, change: { action: 'delivery', accepted: 10_000_000, damaged: 100_000 },
    specId: entries[0].operationId,
    evidence: { name: original.name, type: original.mimeType },
  })
  expect(entries[1].evidence).not.toHaveProperty('data')
  const receiptId = entries[1].operationId
  expect(lots).toMatchObject([{ ...whole, siteId: team.mapping.bakeryId, receiptId, unbilled: 10_000_000 }])
  return receiptId
}

async function variance(page: Page, receiptId: string) {
  await askOwner(page, 'Match invoice CM-01 to delivery DN-1 at BAK')
  await expect(field(page, 'Invoice number')).toHaveValue('CM-01')
  await expect(field(page, 'Supplier')).toHaveValue(supplier)
  await expect(choice(page, 'Unbilled delivery')).toHaveValue(receiptId)
  await field(page, 'Billed quantity').fill('6 kg')
  await field(page, 'Base amount').fill('600.51')
  await field(page, 'Discount').fill('10.50')
  await field(page, 'Freight').fill('20')
  await field(page, 'CGST').fill('15.25')
  await field(page, 'SGST').fill('15.25')
  await button(page, 'Review changes').click()
  await expect(dialog(page).getByRole('alert')).toContainText('Enter a reason')
  await expect(button(page, 'Confirm changes')).toHaveCount(0)
  await field(page, 'Reason').fill('First partial invoice, rate verified')
  await review(page)
  await expect(dialog(page)).toContainText('net expected ₹600.00')
  await expect(dialog(page)).toContainText('tax expected ₹73.20')
  await expect(dialog(page)).toContainText('640.51')
}

async function firstMatch(page: Page, team: Team, receiptId: string) {
  await variance(page, receiptId)
  expect((await book(team)).bills).toHaveLength(0)
  await confirm(page, 'Match invoice')
  await expectLot(page, /Unbilled\s*4000 g/)
  const { lots, bills } = await book(team)
  expect(lots).toMatchObject([{ ...whole, receiptId, unbilled: 4_000_000 }])
  await page.getByText('Invoice · ' + supplier + ' · CM-01', { exact: true }).click()
  await expect(page.getByText('Differences accepted', { exact: true })).toBeVisible()
  expect(bills).toMatchObject([{
    invoiceNumber: 'CM-01', subtotal: 61_001, tax: 3_050, total: 64_051, lines: [{ receiptId, quantity: 6000 }],
  }])
}

async function expectLot(page: Page, balance: RegExp) {
  const lot = page.getByRole('article').filter({ hasText: 'Lot LOT-DN-1' }).filter({ hasText: 'On hand' })
  await expect(lot).toContainText(/On hand\s*10000 g/)
  await expect(lot).toContainText(balance)
}

async function secondMatch(page: Page, first: string, second: string) {
  await button(page, 'Match invoice').click()
  await field(page, 'Supplier').fill(supplier)
  await field(page, 'Invoice number').fill('CM-02')
  await choice(page, 'Unbilled delivery').selectOption(first)
  await field(page, 'Billed quantity').fill('4 kg')
  await field(page, 'Base amount').fill('400.01')
  await button(page, 'Add invoice line').click()
  await choice(page, 'Unbilled delivery').nth(1).selectOption(second)
  await field(page, 'Billed quantity').nth(1).fill('1 kg')
  await field(page, 'Base amount').nth(1).fill('100.02')
  await field(page, 'Reason').fill('Final invoice for both lots')
  await review(page)
  await expect(dialog(page)).toContainText('500.03')
  await confirm(page, 'Match invoice')
  await expectLot(page, /Unbilled\s*0 g/)
}

async function readOriginal(page: Page) {
  await askOwner(page, 'Show delivery evidence DN-1 at BAK')
  const pending = page.waitForEvent('download')
  await button(page, 'Download ' + original.name).click()
  const file = await pending
  expect(file.suggestedFilename()).toBe(original.name)
  expect(await readFile(await file.path())).toEqual(original.buffer)
}

async function baristaAccess(page: Page, team: Team, receiptId: string) {
  await switchToBarista(page, team.barista)
  await expect(page.getByRole('main')).not.toContainText(original.name)
  await button(page, 'Ask AI').click()
  await field(page, 'AI request').fill('Show delivery evidence DN-1 at BAK')
  await button(page, 'Ask').click()
  await expect(dialog(page).getByRole('alert')).toContainText(/cannot perform|does not have access/)
  await expect(button(page, 'Download ' + original.name)).toHaveCount(0)
  await button(page, 'Close').click()
  await button(page, 'Workspaces').click()
  await expect(button(page, 'Inventory management')).toHaveCount(0)
  const url = new URL(endpoint, page.url()).href
  expect((await page.request.get(url)).status()).toBe(403)
  expect((await page.request.put(url, { data: {} })).status()).toBe(403)
  expect((await page.request.get(url + '/' + receiptId + '/file')).status()).toBe(403)
}

test('PUR-02,03,04,08,09 one delivery survives retry and two partial bills leave physical stock unchanged', async ({ page }) => {
  await supplyPractice(page, async team => {
    await priceBaseline(page, team)
    const first = await receive(page, team)
    await firstMatch(page, team, first)
    await delivery(page, 'DN-2', '1 kg')
    await review(page)
    await confirm(page, 'Receive delivery')
    const second = (await book(team)).entries[3].operationId
    await secondMatch(page, first, second)
    const { entries, lots, bills } = await book(team)
    expect(entries.map(row => row.change.action)).toEqual(['spec', 'delivery', 'invoice', 'delivery', 'invoice'])
    expect(lots.find(row => row.receiptId === first)).toMatchObject({ ...whole, unbilled: 0 })
    expect(lots.find(row => row.receiptId === second)).toMatchObject({ remaining: 1_000_000, unbilled: 0 })
    expect(bills.find(row => row.invoiceNumber === 'CM-02')).toMatchObject({
      subtotal: 50_003, total: 50_003, lines: [{ receiptId: first, quantity: 4000 }, { receiptId: second, quantity: 1000 }],
    })
    await readOriginal(page)
    await baristaAccess(page, team, first)
  })
})

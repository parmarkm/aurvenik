import { expect, test, type Page } from '@playwright/test'
import { button, ingredients, manual, preview, setup } from './batch-fixture'

async function checkPaper(page: Page) {
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('button')).toHaveCount(0)
  await expect(page.locator('#root')).toBeHidden()
  await expect(page.getByRole('dialog')).toHaveCSS('overflow', 'visible')
  await expect(page.getByRole('dialog')).toContainText('Practice only')
  await expect(page.getByRole('img', { name: 'Batch plan barcode P000001' })).toBeVisible()
}

test('only a saved plan has a ticket, and exact scanner input reopens its original snapshot', async ({ page }) => {
  const { writes, recipes } = await setup(page)
  await manual(page)
  await preview(page)
  const barcode = page.getByRole('img', { name: 'Batch plan barcode P000001' })
  await expect(barcode).toHaveCount(0)
  await button(page, 'Save plan').click()
  await button(page, 'View Plan #0001').click()
  await expect(barcode).toBeVisible()
  await button(page, 'Done').click()
  recipes[0] = { ...recipes[0], revision: 3, ingredients: [{ ...ingredients[0], grams: 480 }] }
  await button(page, 'Refresh batches').click()
  const search = page.getByLabel('Search plans')
  for (const code of ['P000002', '000001', 'P00001']) {
    await search.fill(code)
    await search.press('Enter')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  await search.fill('P000001')
  await search.press('Enter')
  await expect(barcode).toBeVisible()
  await expect(page.getByRole('dialog')).toContainText('450 g')
  await checkPaper(page)
  expect(writes).toHaveLength(1)
})

test('a print prompt previews the existing ticket and explicit reprints never save again', async ({ page }) => {
  const { writes } = await setup(page)
  await manual(page)
  await preview(page)
  await button(page, 'Save plan').click()
  await button(page, 'View Plan #0001').waitFor()
  await page.evaluate(() => {
    let count = 0
    window.print = () => { document.documentElement.dataset.prints = String(++count) }
  })
  await button(page, 'Batch AI').click()
  await page.getByLabel('Batch instructions').fill('Show plan #0002')
  await button(page, 'Review suggestion').click()
  await expect(page.getByRole('alert')).toContainText('No plan')
  await page.getByLabel('Batch instructions').fill('Print batch plan #0001')
  await button(page, 'Review suggestion').click()
  await expect(page.getByRole('dialog')).toContainText('P000001')
  await expect(page.locator('html')).not.toHaveAttribute('data-prints')
  await button(page, 'Print plan').click()
  await button(page, 'Print plan').click()
  await expect(page.locator('html')).toHaveAttribute('data-prints', '2')
  expect(writes).toHaveLength(1)
})

import { openWorkspace } from './workspace'
import { expect, test } from '@playwright/test'
import { ask, button, draft, manual, preview, prompt, setup } from './batch-fixture'

test('manual approval preserves the operation on a lost response, even after reloading', async ({ page }) => {
  const { writes } = await setup(page, true)
  await manual(page)
  await preview(page)
  expect(writes).toHaveLength(0)
  await button(page, 'Save plan').click()
  await expect(button(page, 'Retry save')).toBeVisible()
  await page.reload()
  await openWorkspace(page, 'Batches')
  await expect(button(page, 'Plan batch')).toBeDisabled()
  await button(page, 'Retry save').click()
  await button(page, 'View Plan #0001').click()
  await expect(page.getByRole('dialog')).toContainText('450 g')
  expect(writes).toEqual([writes[0], writes[0]])
  expect(writes[0]).toMatchObject(draft)
})

test('the mobile AI suggestion opens the same editable form before approval', async ({ page }) => {
  await page.setViewportSize({ width: 365, height: 740 })
  const { writes } = await setup(page)
  await page.route('**/api/assistant/batch', route => {
    expect(route.request().postDataJSON()).toEqual({ prompt })
    return route.fulfill({ json: { ...draft, quantity: 9 } })
  })
  await ask(page)
  await expect(page.getByLabel('Packets')).toHaveValue('9')
  await expect(page.getByRole('alert')).toContainText('whole recipes of 10')
  await button(page, 'Add one recipe').click()
  await expect(page.getByLabel('Packets')).toHaveValue('10')
  await preview(page)
  expect(writes).toHaveLength(0)
  await button(page, 'Save plan').click()
  await expect(button(page, 'View Plan #0001')).toBeVisible()
  expect(writes).toHaveLength(1)
  expect(writes[0]).toMatchObject(draft)
})

test('an AI outage still allows manual planning and cancelling', async ({ page }) => {
  const { writes } = await setup(page)
  await page.route('**/api/assistant/batch', route => route.fulfill({ status: 503, json: { message: 'AI offline' } }))
  await ask(page)
  await expect(page.getByRole('alert')).toContainText('AI offline')
  await manual(page)
  await page.getByLabel('Packets').fill('0')
  await button(page, 'Review plan').click()
  await expect(page.getByRole('alert')).toContainText('1 to 999')
  await page.getByLabel('Packets').fill('10')
  await preview(page)
  await button(page, 'Back').click()
  await button(page, 'Cancel').click()
  expect(writes).toHaveLength(0)
})

for (const field of ['date', 'recipe', 'menu']) {
  test('a stale ' + field + ' prevents approval', async ({ page }) => {
    const { writes, book, recipes, menu } = await setup(page)
    await manual(page)
    if (field === 'date') book.today = '2026-12-30'
    if (field === 'recipe') recipes[0].revision++
    if (field === 'menu') menu.revision++
    await button(page, 'Review plan').click()
    await expect(page.getByRole('alert')).toContainText('changed')
    await expect(button(page, 'Save plan')).toHaveCount(0)
    expect(writes).toHaveLength(0)
  })
}

test('Ask AI opens the batch form from another page and leaves approval to the baker', async ({ page }) => {
  const { writes } = await setup(page)
  await button(page, 'Point of sale').click()
  await page.route('**/api/status', route => route.fulfill({ json: { assistant: true } }))
  await page.route('**/api/assistant', route => route.fulfill({ json: { task: 'batch' } }))
  await page.route('**/api/assistant/batch', route => {
    expect(route.request().postDataJSON()).toEqual({ prompt })
    return route.fulfill({ json: draft })
  })
  await button(page, 'Ask AI').click()
  await page.getByLabel('AI request').fill(prompt)
  await button(page, 'Ask').click()
  await expect(page.getByLabel('Packets')).toHaveValue('10')
  await preview(page)
  await button(page, 'Close').click()
  expect(writes).toHaveLength(0)
})

test('all workspaces fit the header across tablet, mobile and desktop sizes', async ({ page }) => {
  await setup(page)
  await page.evaluate(() => document.fonts.ready)
  for (const width of [320, 375, 480, 660, 661, 768, 921, 1024, 1141, 1260, 1366, 1441]) {
    await page.setViewportSize({ width, height: 785 })
    const clipped = await page.locator('.app-header').evaluate(header => {
      const items = [...header.querySelectorAll('button')]
      return items.filter(button => {
        const bounds = button.getBoundingClientRect()
        return bounds.left < 0 || bounds.right > window.innerWidth || button.scrollWidth > button.clientWidth + 1 ||
          [...button.querySelectorAll('span')].some(label => label.getBoundingClientRect().height > 26)
      }).map(button => button.getAttribute('aria-label') ?? button.textContent)
    })
    expect(clipped, 'header at ' + width).toEqual([])
  }
})

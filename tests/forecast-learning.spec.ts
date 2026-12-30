import { stockChai, payReviewed } from './cleared-sale'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { openStore } from '../server/store'
import { shiftDay } from '../server/store/tradingDay'
import { button } from './batch-fixture'
import { buildSignedInApp } from './fixture-app'
import { ask } from './practice-day/setup'
import { openWorkspace } from './workspace'

const advice = 'Masala Chai production advice'
const date = (day: number) => new Date(shiftDay('2026-12-01', day) + 'T09:00:00+05:30')

async function run(page: Page, history: boolean) {
  let now = date(0)
  const store = await openStore(undefined, () => now)
  const provider = { baseUrl: 'http://127.0.0.1:1', requiresKey: false, model: 'default', catalog: 'info' as const }
  const app = buildSignedInApp(store, history ? provider : undefined)
  if (history) {
    for (let i = 0; i < 8; i++) {
      now = date(i)
      if (i) await store.captureForecast()
      await stockChai(store)
      const items = [{ productId: 'chai', quantity: 10 + i * 2 }]
      await payReviewed(store, { operationId: randomUUID(), service: 'Takeaway', items })
    }
    now = date(8)
  }
  await store.captureForecast()
  await app.register(fastifyStatic, { root: resolve('dist') })
  await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
  return async () => { await app.close(); await store.close() }
}

test('manual learning shows an honest first day and preserves the original when trying a target', async ({ page }) => {
  const close = await run(page, false)
  try {
    await openWorkspace(page, 'Batches')
    await button(page, 'Production advice').click()
    await button(page, 'Advice for Masala Chai').click()
    const detail = page.getByLabel(advice)
    await detail.getByText('Forecast accuracy').click()
    await expect(detail).toContainText('No completed forecasts yet')
    await page.getByLabel('Sales target today').fill('42')
    await button(page, 'Recalculate').click()
    await expect(detail).toContainText('42')
    await detail.getByText('Forecast accuracy').click()
    await expect(detail.getByText(/first forecast/)).toContainText('0 units')
  } finally { await close() }
})

test('a prompt opens the same graded daily results even when the model is unreachable', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  const close = await run(page, true)
  try {
    await ask(page, 'Show forecast accuracy for Masala Chai')
    const detail = page.getByLabel(advice)
    await expect(detail.getByText('Forecast error')).toBeVisible()
    await expect(detail).toContainText('Scored days7')
    await expect(detail).toContainText('reduced average error')
    await detail.getByText(/forecast · 24 sold/).click()
    await expect(detail.getByText('Forecast saved').first()).toBeVisible()
    const dialog = page.getByRole('dialog')
    expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  } finally { await close() }
})

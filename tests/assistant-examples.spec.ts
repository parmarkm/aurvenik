import { expect, test, type Page } from '@playwright/test'
import { evaluations } from '../shared/evaluations'
import { defaultSettings } from '../shared/settings'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function prepare(page: Page) {
  const calls: string[] = []
  const ai = { ...defaultSettings.ai, enabled: true, model: 'default', catalog: 'info' }
  await page.route('**/api/settings', route => route.fulfill({ json: { ...defaultSettings, ai } }))
  await page.route('**/api/status', route => route.fulfill({ json: { assistant: true } }))
  await page.route('**/api/assistant**', route => {
    calls.push(route.request().postDataJSON().prompt)
    return route.fulfill({ status: 503, json: { message: 'AI offline' } })
  })
  await page.goto('/')
  await button(page, 'Add Cappuccino').click()
  await button(page, 'Ask AI').click()
  return { calls, input: page.getByLabel('AI request') }
}

test('the eight action examples only fill the prompt and keep the basket untouched', async ({ page }) => {
  const { input, calls } = await prepare(page)
  await expect(button(page, 'Ask')).toBeDisabled()
  for (const sample of evaluations.filter(item => !['sales', 'products', 'receipt', 'routing'].includes(item.id))) {
    await button(page, sample.title).click()
    const expected = sample.id === 'hold' ? 'Hold this order as Table 4' : sample.prompt
    await expect(input).toHaveValue(expected)
    await expect(input).toBeFocused()
    await expect(button(page, 'Ask')).toBeEnabled()
  }
  await button(page, 'Close').click()
  expect(calls).toEqual([])
  await expect(page.getByRole('complementary')).toContainText('₹120')
})

test('a cashier can edit a long prompt on mobile and send only the revised text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  const { calls, input } = await prepare(page)
  await button(page, 'Plan a batch').click()
  await expect(input).toHaveValue(/10 bread packets/)
  const prompt = 'Plan 6 bread packets, mfg today, exp +3 days'
  await input.fill(prompt)
  await input.press('End')
  await input.press('Shift+Enter')
  await expect(input).toHaveValue(prompt + '\n')
  expect(calls).toEqual([])
  await input.press('Backspace')
  await input.press('Enter')
  await expect(page.getByRole('alert')).toHaveText('AI offline')
  expect(calls).toEqual([prompt])
  const dialog = page.getByRole('dialog')
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await button(page, 'Close').click()
  await expect(page.getByRole('button', { name: /View order/ })).toContainText('₹120')
})

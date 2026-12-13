import { expect, test, type Page, type Route } from '@playwright/test'
import { defaultSettings } from '../shared/settings'

const gateway = { provider: 'litellm', baseUrl: 'http://127.0.0.1:4000' }
const model = 'default'
const namedModels = ['llama3.2:1b', 'qwen2.5-coder-14b', 'qwen2.5:7b', 'gpt-oss-20b']
const catalog = {
  models: [...namedModels, model],
  limits: [{ name: model, maxInputTokens: 32768 }],
}

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

function checkRequest(route: Route, method: string, payload: object) {
  const request = route.request()
  expect(request.method()).toBe(method)
  expect(request.headers().authorization).toBeUndefined()
  expect(request.postDataJSON()).toEqual(payload)
}

async function mockGateway(page: Page, discovery: typeof catalog | string = catalog) {
  const saved = { ...gateway, model, enabled: true }
  let writes = 0
  await page.route('**/api/settings', route => route.fulfill({
    json: writes ? { ...defaultSettings, ai: saved } : defaultSettings,
  }))
  await page.route('**/api/settings/ai/test', route => {
    checkRequest(route, 'POST', gateway)
    if (typeof discovery === 'string') return route.fulfill({ status: 503, json: { message: discovery } })
    return route.fulfill({ json: discovery })
  })
  await page.route('**/api/settings/ai/test-model', route => {
    checkRequest(route, 'POST', { ...gateway, model })
    return route.fulfill({ json: { ok: true } })
  })
  await page.route('**/api/settings/ai', route => {
    checkRequest(route, 'PUT', saved)
    writes++
    return route.fulfill({ json: { ...defaultSettings, ai: saved } })
  })
  return () => writes
}

async function openAI(page: Page) {
  await page.goto('/')
  await button(page, 'Settings').click()
  await button(page, 'AI').click()
}

async function expectNoModelPicker(page: Page) {
  for (const alias of catalog.models) await expect(button(page, alias)).toHaveCount(0)
  await expect(page.getByRole('combobox')).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: /model/i })).toHaveCount(0)
}

test('mobile LiteLLM setup tests and saves only the default route without a browser key', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  const writes = await mockGateway(page)
  await openAI(page)
  await button(page, 'LiteLLM').click()
  await expect(page.locator('input[type="password"]')).toHaveCount(0)
  await button(page, 'Test connection').click()
  await expect(page.getByText('Default route available')).toBeVisible()
  await expectNoModelPicker(page)
  const enabled = page.getByRole('switch', { name: 'Enable AI' })
  await enabled.click()
  await button(page, 'Test model').click()
  await expect(page.getByText('Model passed')).toBeVisible()
  expect(writes()).toBe(0)
  await button(page, 'Save changes').click()
  await expect(page.getByText('Changes saved')).toBeVisible()
  expect(writes()).toBe(1)
  await openAI(page)
  await expect(button(page, 'LiteLLM')).toHaveAttribute('aria-pressed', 'true')
  await expect(enabled).toBeChecked()
  await expect(button(page, 'Save changes')).toBeDisabled()
})

test('LiteLLM cannot substitute a named model when the default route is missing', async ({ page }) => {
  const writes = await mockGateway(page, { models: namedModels, limits: [] })
  await openAI(page)
  await button(page, 'LiteLLM').click()
  await button(page, 'Test connection').click()
  await expect(page.getByRole('alert')).toContainText(/default/i)
  await expect(button(page, 'Test model')).toBeDisabled()
  await expectNoModelPicker(page)
  expect(writes()).toBe(0)
})

test('LiteLLM discovery shows the server’s safe error and leaves saved settings untouched', async ({ page }) => {
  const message = 'The LiteLLM key is missing on this counter.'
  const writes = await mockGateway(page, message)
  await openAI(page)
  await button(page, 'LiteLLM').click()
  await button(page, 'Test connection').click()
  await expect(page.getByRole('alert')).toContainText(message)
  expect(writes()).toBe(0)
})

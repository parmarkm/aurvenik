import { openWorkspace } from './workspace'
import { expect, test, type Page, type Route } from '@playwright/test'
import { defaultSettings } from '../shared/settings'

const baseUrl = 'http://127.0.0.1:4000'
const apiKey = 'test-only-credential'
const challenge = { state: 'key-required', rejected: false }
const ready = {
  state: 'ready', catalog: 'models', models: ['test', 'default'], requiresKey: true,
  limits: [{ name: 'default', maxInputTokens: 32768 }],
}
const saved = { baseUrl, model: 'default', enabled: true, catalog: 'models', requiresKey: true }

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

function checkRequest(route: Route, method: string, payload: object) {
  const request = route.request()
  expect(request.method()).toBe(method)
  expect(request.headers().authorization).toBeUndefined()
  expect(request.postDataJSON()).toEqual(payload)
}

async function mockSettings(page: Page) {
  let writes = 0
  await page.route('**/api/settings', route => route.fulfill({
    json: writes ? { ...defaultSettings, ai: saved } : defaultSettings,
  }))
  await page.route('**/api/settings/ai/test-model', route => {
    checkRequest(route, 'POST', { baseUrl, apiKey })
    return route.fulfill({ json: { ok: true, requiresKey: true } })
  })
  await page.route('**/api/settings/ai', route => {
    checkRequest(route, 'PUT', { ...saved, apiKey })
    writes++
    return route.fulfill({ json: { ...defaultSettings, ai: saved } })
  })
  return () => writes
}

async function openAI(page: Page) {
  await page.goto('/')
  await openWorkspace(page, 'Settings')
  await button(page, 'AI').click()
}

async function discoverWithKey(page: Page) {
  await page.route('**/api/settings/ai/test', route => {
    checkRequest(route, 'POST', { baseUrl, apiKey })
    return route.fulfill({ json: ready })
  }, { times: 1 })
  await page.route('**/api/settings/ai/test', route => {
    checkRequest(route, 'POST', { baseUrl })
    return route.fulfill({ json: challenge })
  }, { times: 1 })
  const key = page.getByLabel('API key', { exact: true })
  await expect(key).not.toBeVisible()
  await button(page, 'Test connection').click()
  await expect(key).toHaveAttribute('type', 'password')
  await key.fill(apiKey)
  await button(page, 'Test connection').click()
  await expect(button(page, 'Test model')).toBeEnabled()
  await expect(page.getByText(/\bdefault\b/i).or(page.locator('input[value="default"]')).first()).toBeVisible()
}

async function expectNoModelPicker(page: Page) {
  await expect(button(page, 'test')).toHaveCount(0)
  await expect(page.getByRole('combobox')).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: /model/i }).and(page.locator(':read-write'))).toHaveCount(0)
}

test('mobile setup requests a key only when needed and tests the default before saving', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  const writes = await mockSettings(page)
  await openAI(page)
  await expect(page.getByLabel('API URL')).toHaveValue('http://127.0.0.1')
  await expect(page.getByLabel('Port')).toHaveValue('4000')
  await expect(page.getByRole('button', { name: /Ollama|LiteLLM/i })).toHaveCount(0)
  await discoverWithKey(page)
  await expectNoModelPicker(page)
  const enabled = page.getByRole('switch', { name: 'Enable AI' })
  await enabled.click()
  await button(page, 'Test model').click()
  await expect(page.getByText('Model passed')).toBeVisible()
  expect(writes()).toBe(0)
  await button(page, 'Save changes').click()
  await expect(page.getByText('Changes saved')).toBeVisible()
  expect(writes()).toBe(1)
  await expect(page.locator('input[type="password"][value="' + apiKey + '"]')).toHaveCount(0)
  await openAI(page)
  await expect(enabled).toBeChecked()
  await expect(button(page, 'Save changes')).toBeDisabled()
})

test('a server without default cannot substitute a named model', async ({ page }) => {
  const writes = await mockSettings(page)
  await page.route('**/api/settings/ai/test', route => {
    checkRequest(route, 'POST', { baseUrl })
    return route.fulfill({ json: { ...ready, models: ['test'], limits: [], requiresKey: false } })
  })
  await openAI(page)
  await button(page, 'Test connection').click()
  await expect(page.getByRole('alert')).toContainText(/default/i)
  await expect(button(page, 'Test model').and(page.locator(':enabled'))).toHaveCount(0)
  await expectNoModelPicker(page)
  expect(writes()).toBe(0)
})

for (const [field, value, changedUrl] of [
  ['Port', '5000', 'http://127.0.0.1:5000'],
  ['API URL', 'http://localhost', 'http://localhost:4000'],
]) {
  test('editing ' + field + ' clears the prior model result and never forwards its key', async ({ page }) => {
    const writes = await mockSettings(page)
    await page.route('**/api/settings/ai/test', route => {
      checkRequest(route, 'POST', { baseUrl: changedUrl })
      return route.fulfill({ json: challenge })
    })
    await openAI(page)
    await discoverWithKey(page)
    await button(page, 'Test model').click()
    await expect(page.getByText('Model passed')).toBeVisible()
    await page.getByLabel(field).fill(value)
    await expect(page.getByText('Model passed')).not.toBeVisible()
    await expect(button(page, 'Test model').and(page.locator(':enabled'))).toHaveCount(0)
    await button(page, 'Test connection').click()
    await expect(page.getByLabel('API key', { exact: true })).toHaveValue('')
    expect(writes()).toBe(0)
  })
}

test('checking a saved connection again does not prompt to discard unchanged settings', async ({ page }) => {
  await page.route('**/api/settings', route => route.fulfill({ json: { ...defaultSettings, ai: saved } }))
  await page.route('**/api/settings/ai/test', route => route.fulfill({ json: ready }))
  await openAI(page)
  await button(page, 'Test connection').click()
  await expect(button(page, 'Test model')).toBeEnabled()
  await expect(button(page, 'Save changes')).toBeDisabled()
  await expect(button(page, 'Discard')).toHaveCount(0)
  await button(page, 'Point of sale').click()
  await expect(button(page, 'Add Cappuccino')).toBeVisible()
})

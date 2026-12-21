import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner } from './company-fixture'
import { employeePractice, field, switchToBarista } from './employee-fixture'
import { openWorkspace } from './workspace'

const path = '/api/settings/otp'
const gateway = 'https://gateway.example.com/send'
const toggle = (page: Page) => page.getByRole('switch', { name: 'Enable customer OTP' })
const save = (page: Page) => button(page, 'Save changes')
const url = (page: Page) => field(page, 'Gateway URL')
const token = (page: Page) => field(page, 'Bearer token')

async function open(page: Page) {
  await openWorkspace(page, 'Settings')
  await button(page, 'OTP').click()
  await expect(toggle(page)).toHaveAttribute('aria-checked', 'false')
  await expect(url(page)).toHaveCount(0)
}

async function dropFirstReply(page: Page) {
  const attempts: string[] = []
  await page.route('**' + path, async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    attempts.push(route.request().postDataJSON().operationId)
    if (attempts.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort('connectionreset')
  })
  await save(page).click()
  await expect(token(page)).toBeDisabled()
  await button(page, 'Retry save').click()
  await expect(page.getByText('OTP settings saved')).toBeVisible()
  expect(attempts[0]).toBeTruthy()
  expect(attempts).toEqual([attempts[0], attempts[0]])
}

test('OTP-02/03 · mobile approval validates the endpoint and retries one interrupted save', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await employeePractice(page, async () => {
    await open(page)
    await toggle(page).click()
    await expect(token(page)).toHaveAttribute('type', 'password')
    await url(page).fill('http://gateway.example.com/send')
    const secret = randomUUID()
    await token(page).fill(secret)
    await save(page).click()
    await expect(page.getByRole('alert')).toContainText('HTTPS')
    await url(page).fill(gateway)
    await expect(token(page)).toHaveValue('')
    await token(page).fill(secret)
    await dropFirstReply(page)
    await expect(token(page)).toHaveValue('')
    const persisted = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
    expect(persisted).not.toContain(secret)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
    await url(page).fill(gateway + '/other')
    await expect(token(page)).toHaveJSProperty('required', true)
    await button(page, 'Discard').click()
    await expect(url(page)).toHaveValue(gateway)
  })
})

test('OTP-01 · leaving a draft requires confirmation and switching accounts hides all settings', async ({ page }) => {
  await employeePractice(page, async ({ barista }) => {
    await askOwner(page, 'Open OTP settings')
    await toggle(page).click()
    await url(page).fill(gateway)
    await token(page).fill(randomUUID())
    page.once('dialog', dialog => dialog.dismiss())
    await button(page, 'Company profile').click()
    await expect(url(page)).toHaveValue(gateway)
    await button(page, 'Switch account').click()
    await expect(page.getByText('Save or discard your settings changes before switching accounts.')).toBeVisible()
    await button(page, 'Go back').click()
    await switchToBarista(page, barista)
    await expect(token(page)).toHaveCount(0)
    await expect(button(page, 'Add Cappuccino')).toBeVisible()
    await button(page, 'Workspaces').click()
    await expect(button(page, 'Settings')).toHaveCount(0)
    const results = await page.evaluate(async endpoints =>
      Promise.all(endpoints.map(async endpoint => (await fetch(endpoint)).status)), ['/api/settings', path, '/api/counter/preferences'])
    expect(results).toEqual([403, 403, 200])
  })
})

test('OTP-02/04 · prompts propose changes while saving stays manual and disabling clears credentials', async ({ page }) => {
  await employeePractice(page, async () => {
    let writes = 0
    page.on('request', req => { if (req.url().endsWith(path) && req.method() === 'PUT') writes++ })
    await askOwner(page, 'Enable customer OTP')
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'true')
    await url(page).fill(gateway)
    await token(page).fill(randomUUID())
    expect(writes).toBe(0)
    await save(page).click()
    await expect(page.getByText('OTP settings saved')).toBeVisible()
    await field(page, 'Settings instructions').fill('Disable customer OTP')
    await button(page, 'Preview').click()
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'false')
    await expect(page.getByText(/Saving clears the gateway/)).toBeVisible()
    expect(writes).toBe(1)
    await save(page).click()
    await expect(page.getByText('OTP settings saved')).toBeVisible()
    await askOwner(page, 'Configure OTP gateway')
    await expect(url(page)).toHaveValue('')
    await expect(token(page)).toHaveJSProperty('required', true)
    expect(writes).toBe(2)
  })
})

test('OTP-03 · another tab rotates a token and a stale disable must reload the saved gateway', async ({ page }) => {
  await employeePractice(page, async () => {
    await askOwner(page, 'Configure OTP gateway')
    await url(page).fill(gateway)
    await token(page).fill(randomUUID())
    await save(page).click()
    await expect(page.getByText('OTP settings saved')).toBeVisible()
    await askOwner(page, 'Disable customer OTP')
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'false')
    const other = await page.context().newPage()
    try {
      await other.goto(page.url())
      await askOwner(other, 'Configure OTP gateway')
      await token(other).fill(randomUUID())
      await save(other).click()
      await expect(other.getByText('OTP settings saved')).toBeVisible()
    } finally { await other.close() }
    await save(page).click()
    await button(page, 'Reload settings').click()
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'true')
    await expect(token(page)).toHaveValue('')
    await expect(save(page)).toBeDisabled()
  })
})

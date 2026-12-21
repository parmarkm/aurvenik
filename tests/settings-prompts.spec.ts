import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildSignedInApp as buildApp } from './fixture-app'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { openWorkspace } from './workspace'

async function ask(page: Page, request: string) {
  await button(page, 'Ask AI').click()
  await page.getByLabel('AI request').fill(request)
  await button(page, 'Ask').click()
  await expect(page.getByRole('dialog', { name: 'Ask Aurvenik' })).toBeHidden()
}

async function business(page: Page) {
  await ask(page, 'Set business name to Nu’Ark')
  const name = page.getByLabel('Business name')
  await expect(name).toHaveValue('Nu’Ark')
  await name.fill('Nu’Ark Cafe')
  await ask(page, 'Set default order type to Takeaway')
  await expect(button(page, 'Takeaway')).toHaveAttribute('aria-pressed', 'true')
  await expect(name).toHaveValue('Nu’Ark Cafe')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
}

async function receipts(page: Page) {
  await ask(page, 'Set receipt footer to Come again!')
  await expect(page.getByLabel('Receipt footer')).toHaveValue('Come again!')
  await ask(page, 'Hide contact details on receipts')
  await expect(page.getByRole('switch', { name: 'Show contact details' })).toHaveAttribute('aria-checked', 'false')
  await expect(page.getByLabel('Receipt footer')).toHaveValue('Come again!')
  await button(page, 'Discard').click()
}

async function branding(page: Page) {
  let uploads = 0
  page.on('filechooser', () => { uploads++ })
  await ask(page, 'Upload secondary logo')
  await expect(button(page, 'Upload secondary logo')).toBeFocused()
  expect(uploads).toBe(0)
  await ask(page, 'Preview thermal receipt')
  await expect(button(page, 'Receipt')).toHaveAttribute('aria-pressed', 'true')
  await ask(page, 'Remove secondary logo')
  await expect(button(page, 'Remove secondary logo')).toHaveCount(0)
  await expect(button(page, 'Remove primary logo')).toBeVisible()
  await button(page, 'Discard').click()
}

test('settings prompts share one editable draft and never upload or change the connection', async ({ page }) => {
  test.setTimeout(60_000)
  const store = await openStore()
  const app = buildApp(store, { baseUrl: 'http://127.0.0.1:4000', model: 'default' })
  try {
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await business(page)
    expect(await store.settings.read()).toEqual({})
    await button(page, 'Save changes').click()
    await expect(page.getByText('Changes saved', { exact: true })).toBeVisible()
    const saved = await store.settings.read()
    expect(saved.general).toMatchObject({ businessName: 'Nu’Ark Cafe', defaultService: 'Takeaway' })
    await receipts(page)
    await branding(page)
    await ask(page, 'Disable AI')
    await expect(page.getByRole('switch', { name: 'Enable AI' })).toHaveAttribute('aria-checked', 'true')
    await expect(button(page, 'Save changes')).toBeDisabled()
    expect(await store.settings.read()).toEqual(saved)
  } finally { await app.close(); await store.close() }
})

test('when AI is off the local prompt still prepares a draft for manual review', async ({ page }) => {
  await page.goto('/')
  await openWorkspace(page, 'Settings')
  await button(page, 'Settings prompt').click()
  const text = page.getByLabel('Settings instructions')
  for (const example of ['Set receipt footer to OTP 123456', 'Set receipt footer to customer 9876543210']) {
    await text.fill(example)
    await button(page, 'Preview').click()
    expect(await text.evaluate(node => (node as HTMLInputElement).validationMessage)).toContain('Verify phone')
    await expect(button(page, 'Save changes')).toBeDisabled()
  }
  await text.fill('Set phone to invalid')
  await button(page, 'Preview').click()
  await expect(page.getByRole('alert')).toContainText('Try')
  await expect(button(page, 'Save changes')).toBeDisabled()
  await page.getByLabel('Settings instructions').fill('Set phone to 98765')
  await button(page, 'Preview').click()
  await expect(page.getByLabel('Phone number')).toHaveValue('98765')
  await button(page, 'Discard').click()
})

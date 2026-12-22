import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { staffRoles, staffRoleLabels, type StaffRole } from '../shared/staff'
import { button } from './batch-fixture'
import { askOwner } from './company-fixture'
import { employeePractice, field, owner, type Team } from './employee-fixture'
import { openWorkspace } from './workspace'

async function assign(team: Team, role: StaffRole) {
  const { revision } = await team.store.directory.read()
  return team.store.directory.save({
    operationId: randomUUID(), username: 'sam', revision, role, active: true,
  }, owner)
}

async function switchStaff(page: Page, username: string, password: string, role: StaffRole) {
  await button(page, 'Switch account').click()
  await page.getByRole('combobox', { name: 'Account', exact: true }).selectOption(username)
  await field(page, 'Password').fill(password)
  await button(page, 'Switch and continue').click()
  await expect(page.getByTitle(username + ' · ' + staffRoleLabels[role])).toBeVisible()
}

async function noSettings(page: Page) {
  await expect(page.getByRole('heading', { name: 'Settings' })).toHaveCount(0)
  await button(page, 'Workspaces').click()
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
  await expect(button(page, 'Settings')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await button(page, 'Ask AI').click()
  await page.getByText('Browse prompts by workspace').click()
  await expect(button(page, 'AI settings')).toHaveCount(0)
  const groups = page.getByLabel('Prompt workspace').locator('option')
  await expect(groups.filter({ hasText: /^Settings$/ })).toHaveCount(0)
  await field(page, 'AI request').fill('Open settings')
  await button(page, 'Ask').click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('cannot perform')
  await page.keyboard.press('Escape')
}

async function directRequests(page: Page) {
  const api = (path: string) => new URL('/api/' + path, page.url()).href
  const { context } = await (await page.request.get(new URL('/staff/session', page.url()).href)).json()
  const headers = { 'X-Aurvenik-Session': context }
  for (const endpoint of ['settings', 'settings/otp', 'company/profile', 'company/billing', 'company/billing/pos']) {
    expect((await page.request.get(api(endpoint), { headers })).status()).toBe(403)
  }
  const write = { headers, data: {} }
  for (const path of ['settings/general', 'settings/ai', 'settings/branding', 'settings/receipt', 'settings/otp', 'company/billing', 'company/billing/pos']) {
    expect((await page.request.put(api(path), write)).status()).toBe(403)
  }
  for (const path of ['settings/ai/test', 'company/billing/preview', 'company/billing/document', 'company/billing/pos/preview']) {
    expect((await page.request.post(api(path), write)).status()).toBe(403)
  }
  const report = { headers, data: { topic: 'general', detail: true } }
  expect((await page.request.post(api('assistant/insight'), report)).status()).toBe(403)
  const prefs = await page.request.get(api('counter/preferences'), { headers })
  expect(prefs.status()).toBe(200)
  expect((await prefs.json()).ai).toEqual({ enabled: false })
}

test('DP-04 · only the Owner sees Settings privileges in menus, assistant or direct requests', async ({ page }) => {
  await employeePractice(page, async team => {
    await askOwner(page, 'Open settings')
    await expect(field(page, 'Business name')).toBeVisible()
    for (const role of staffRoles.filter(role => role !== 'admin')) {
      await test.step(role, async () => {
        await assign(team, role)
        await switchStaff(page, 'sam', team.barista, role)
        await noSettings(page)
        await directRequests(page)
        await switchStaff(page, owner, team.password, 'admin')
        await openWorkspace(page, 'Settings')
        await expect(field(page, 'Business name')).toBeVisible()
      })
    }
  })
})

async function outage(page: Page) {
  await page.route('**/staff/session', route => route.abort(), { times: 1 })
  await page.clock.fastForward(31_000)
  await expect(page.getByRole('dialog', { name: 'Counter locked' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Check access')).toBeVisible()
}

test('DP-04 · a failed recheck hides private views and a revoked account loses its draft', async ({ page, request }) => {
  await page.clock.install()
  await employeePractice(page, async team => {
    const { revision } = await assign(team, 'admin')
    await switchStaff(page, 'sam', team.barista, 'admin')
    await openWorkspace(page, 'Settings')
    const draft = field(page, 'Business name')
    await draft.fill('Fictional Draft')
    await outage(page)
    await expect(draft).toBeHidden()
    await button(page, 'Check access').click()
    await expect(draft).toHaveValue('Fictional Draft')
    const credentials = { username: owner, password: team.password }
    const response = await request.post(new URL('/staff/sign-in', page.url()).href, { data: credentials })
    const headers = { 'X-Aurvenik-Session': (await response.json()).context }
    const data = { operationId: randomUUID(), revision, username: 'sam', role: 'cafe', active: true }
    expect((await request.put(new URL('/api/staff', page.url()).href, { headers, data })).ok()).toBe(true)
    await page.clock.fastForward(31_000)
    await expect(button(page, 'Sign in')).toBeVisible()
    await expect(draft).toHaveCount(0)
  })
})

test('DP-04 · checkout is not polled and a Customer dialog is shielded on lost access', async ({ page }) => {
  await page.clock.install()
  await employeePractice(page, async () => {
    const sessions: string[] = []
    page.on('request', req => { if (req.url().endsWith('/staff/session')) sessions.push(req.url()) })
    await page.clock.fastForward(31_000)
    expect(sessions).toHaveLength(0)
    await button(page, 'Customer').click()
    const panel = page.getByRole('dialog', { name: 'Customer', exact: true })
    await expect(panel).toBeVisible()
    await outage(page)
    await expect(panel).toBeHidden()
    await button(page, 'Check access').click()
    await expect(panel).toBeVisible()
    await button(page, 'Continue as walk-in').click()
    await expect(button(page, 'Add Cappuccino')).toBeVisible()
  })
})

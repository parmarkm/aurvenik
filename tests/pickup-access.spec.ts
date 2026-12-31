import { randomUUID } from 'node:crypto'
import { test, expect, type Page } from '@playwright/test'
import { actions, type PreorderAction, type PreorderPolicy } from '../shared/preorders'
import { staffRoles, hasStaffPermission, type StaffRole } from '../shared/staff'
import { button } from './batch-fixture'
import { billingOwner } from './billingFixture'
import { practice } from './billing-ui'
import { configure } from './pickupFixture'
import { openWorkspace } from './workspace'

type Shop = Parameters<Parameters<typeof practice>[1]>[0]
const samples: Record<PreorderAction, string> = {
  book: 'Start a pickup booking', advance: 'Record a ₹200 advance for pre-order 12.',
  approve: 'Approve advance refund for pre-order B12.', record: 'Record advance refund for pre-order B12.',
  cancel: 'Cancel pre-order 12.', fulfil: 'Fulfil pre-order 12.', pickup: 'Can I hand over pre-order 12?',
}

async function account(team: Shop, role: StaffRole) {
  if (role === 'admin') return { username: billingOwner.username, password: team.ownerPassword }
  if (role === 'cashier') return { username: 'sam', password: team.barista }
  const { revision } = await team.store.directory.read()
  const credentials = { username: 'trial-' + role, password: randomUUID() }
  await team.store.directory.save({ operationId: randomUUID(), revision, ...credentials, role, active: true }, billingOwner.username)
  return credentials
}

function assign(role: StaffRole, username: string, allowed: boolean) {
  return (policy: PreorderPolicy) => {
    if (role !== 'admin' && !policy.assigned.some(a => a.username === username)) policy.assigned.push({ username, role })
    policy.grants[role] = allowed ? [...actions] : []
  }
}

async function check(page: Page, active: boolean) {
  const url = (path: string) => new URL(path, page.url()).href
  const { context, preorders } = await (await page.request.get(url('/staff/session'))).json()
  const headers = { 'X-Aurvenik-Session': context }
  expect(preorders.actions).toEqual(active ? actions : [])
  for (const key of actions) {
    const reply = await page.request.post(url('/api/assistant'), { headers, data: { prompt: samples[key] } })
    expect(reply.status(), samples[key]).toBe(active ? 200 : 403)
    if (active) expect(await reply.json()).toEqual({ task: 'sales' })
  }
  for (const path of ['/api/pickups', '/api/preorder-advances', '/api/preorder-refunds']) {
    expect((await page.request.get(url(path), { headers })).status(), path).toBe(active ? 200 : 403)
  }
}

async function exercise(team: Shop, page: Page, role: StaffRole) {
  const credentials = await account(team, role)
  await configure(team.store, assign(role, credentials.username, true))
  const other = await page.context().browser()!.newPage()
  try {
    const login = await other.request.post(new URL('/staff/sign-in', page.url()).href, { data: credentials })
    expect(login.status(), role).toBe(200)
    await other.goto(page.url())
    const counter = hasStaffPermission(role, 'counter')
    await openWorkspace(other, counter ? 'Sales' : 'Pre-orders')
    await expect(button(other, 'Book pickup')).toBeVisible()
    await expect(button(other, 'Pre-order advances')).toBeVisible()
    await expect(button(other, 'Pre-order refunds')).toBeVisible()
    for (const action of ['Fulfil order', 'Check pickup', 'Cancel booking']) await expect(button(other, action)).toBeVisible()
    if (!counter) await expect(other.getByText('Today’s sales')).toHaveCount(0)
    await button(other, 'Ask AI').click()
    await other.getByText('Browse prompts by workspace').click()
    await other.getByLabel('Prompt workspace').selectOption('Counter')
    await expect(button(other, 'Start a pickup booking for two loaves Review')).toBeVisible()
    await other.keyboard.press('Escape')
    await check(other, true)
    await configure(team.store, assign(role, credentials.username, false))
    await other.evaluate(() => window.dispatchEvent(new Event('focus')))
    await expect(button(other, 'Book pickup')).toHaveCount(0)
    await expect(button(other, 'Pre-order advances')).toHaveCount(0)
    await expect(button(other, 'Pre-order refunds')).toHaveCount(0)
    await check(other, false)
  } finally { await other.close() }
  if (role !== 'admin' && role !== 'cashier') {
    await configure(team.store, p => { p.assigned = p.assigned.filter(a => a.username !== credentials.username) })
    const { revision } = await team.store.directory.read()
    await team.store.directory.save({
      operationId: randomUUID(), revision, role, username: credentials.username, active: false,
    }, billingOwner.username)
  }
}

test('OB-02D-02 · each role uses configured grants through screens, local prompts and authenticated routes', async ({ page }) => {
  await practice(page, async team => {
    for (const role of staffRoles) await exercise(team, page, role)
  })
})

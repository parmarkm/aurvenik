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
const handover = 'Record handover for pre-order B12'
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
  for (const prompt of [...Object.values(samples), handover]) {
    const reply = await page.request.post(url('/api/assistant'), { headers, data: { prompt } })
    expect(reply.status(), prompt).toBe(active ? 200 : 403)
    if (active) expect(await reply.json()).toEqual({ task: 'sales' })
  }
  for (const path of ['/api/pickups', '/api/preorder-advances', '/api/preorder-refunds']) {
    expect((await page.request.get(url(path), { headers })).status(), path).toBe(active ? 200 : 403)
  }
}

async function verifyControls(page: Page, role: StaffRole) {
  const counter = hasStaffPermission(role, 'counter')
  await openWorkspace(page, counter ? 'Sales' : 'Pre-orders')
  await expect(button(page, 'Book pickup')).toBeVisible()
  await expect(button(page, 'Pre-order advances')).toBeVisible()
  await expect(button(page, 'Pre-order refunds')).toBeVisible()
  for (const action of ['Fulfil order', 'Check pickup', 'Cancel booking']) await expect(button(page, action)).toBeVisible()
  if (!counter) await expect(page.getByText('Today’s sales')).toHaveCount(0)
  await button(page, 'Ask AI').click()
  await page.getByText('Browse prompts by workspace').click()
  await page.getByLabel('Prompt workspace').selectOption('Counter')
  await expect(button(page, 'Start a pickup booking for two loaves Review')).toBeVisible()
  await expect(button(page, handover + ' Review')).toBeVisible()
  await page.keyboard.press('Escape')
}

async function verifyRevocation(page: Page) {
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  for (const action of ['Book pickup', 'Check pickup', 'Pre-order advances', 'Pre-order refunds']) {
    await expect(button(page, action)).toHaveCount(0)
  }
  await check(page, false)
}

async function exercise(team: Shop, page: Page, role: StaffRole) {
  const credentials = await account(team, role)
  await configure(team.store, assign(role, credentials.username, true))
  const other = await page.context().browser()!.newPage()
  try {
    const login = await other.request.post(new URL('/staff/sign-in', page.url()).href, { data: credentials })
    expect(login.status(), role).toBe(200)
    await other.goto(page.url())
    await verifyControls(other, role)
    await check(other, true)
    await configure(team.store, assign(role, credentials.username, false))
    await verifyRevocation(other)
  } finally { await other.close() }
  if (role !== 'admin' && role !== 'cashier') {
    await configure(team.store, p => { p.assigned = p.assigned.filter(a => a.username !== credentials.username) })
    const { revision } = await team.store.directory.read()
    await team.store.directory.save({
      operationId: randomUUID(), revision, role, username: credentials.username, active: false,
    }, billingOwner.username)
  }
}

test('OB-02D-02 / OB-02E · each role uses configured grants through screens, local prompts and authenticated routes', async ({ page }) => {
  await practice(page, async team => {
    for (const role of staffRoles) await exercise(team, page, role)
  })
})

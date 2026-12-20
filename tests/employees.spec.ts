import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner } from './company-fixture'
import { employeePractice, field, owner, path, retryApproval, switchToBarista, type Team } from './employee-fixture'
import { openWorkspace } from './workspace'

const person = { code: 'E01', name: 'Asha Rao', job: 'Pastry chef', active: true, username: '', duties: [] }
const add = 'Add employee E01 named Asha Rao as Pastry chef'
const review = (page: Page) => button(page, 'Review employee').click()
const confirm = (page: Page) => button(page, 'Confirm employee').click()

async function positions(page: Page, { mapping, store }: Team, prompted: boolean) {
  if (prompted) await askOwner(page, 'Map bakery BAK and outlet CAF')
  else {
    await openWorkspace(page, 'Staff')
    await button(page, 'Employees').click()
    await button(page, 'Set up sites').click()
    await page.getByRole('combobox', { name: 'Bakery site', exact: true }).selectOption(mapping.bakeryId)
    await page.getByRole('combobox', { name: 'Outlet site', exact: true }).selectOption(mapping.outletId)
  }
  await expect(page.getByRole('combobox', { name: 'Bakery site', exact: true })).toHaveValue(mapping.bakeryId)
  await expect(page.getByRole('combobox', { name: 'Outlet site', exact: true })).toHaveValue(mapping.outletId)
  await button(page, 'Review sites').click()
  expect((await store.workforce.read()).mapping).toBeNull()
  await button(page, 'Confirm sites').press('Enter')
  await expect(button(page, 'Add employee')).toBeVisible()
  expect((await store.workforce.read()).mapping).toEqual(mapping)
}

async function draft(page: Page, prompted: boolean) {
  if (prompted) await askOwner(page, add)
  else {
    await button(page, 'Add employee').click()
    await field(page, 'Employee code').fill(person.code)
    await field(page, 'Full name').fill(person.name)
    await field(page, 'Job').fill(person.job)
  }
  await expect(page.getByRole('combobox', { name: 'Linked account', exact: true })).toHaveValue('')
  await review(page)
  await expect(page.getByRole('dialog')).toContainText(person.name)
}

async function link(page: Page, prompted: boolean) {
  if (prompted) await askOwner(page, 'Link employee E01 to chef')
  else {
    await button(page, 'Edit employee E01').click()
    await page.getByRole('combobox', { name: 'Linked account', exact: true }).selectOption('chef')
  }
  await expect(page.getByRole('combobox', { name: 'Linked account', exact: true })).toHaveValue('chef')
  await page.getByRole('checkbox', { name: /Review bakery shortages/ }).check()
  await review(page)
  await confirm(page)
  await expect(button(page, 'Review access E01')).toBeVisible()
}

async function verifyAccess(page: Page, prompted: boolean) {
  if (prompted) await askOwner(page, 'Show access for employee E01')
  else await button(page, 'Review access E01').click()
  const details = page.getByRole('dialog', { name: 'Employee access' })
  for (const expected of ['Executive Chef', 'Review bakery shortages', 'BAK', 'Salary access is unavailable']) {
    await expect(details).toContainText(expected)
  }
  await button(page, 'Done').click()
  if (prompted) await askOwner(page, 'Show employee history')
  else await button(page, 'Employee history').click()
  await expect(page.getByRole('heading', { name: 'Employee history' })).toBeVisible()
  await expect(page.getByRole('main')).toContainText(owner)
  await expect(page.getByRole('main')).toContainText(person.name)
}

async function guardAssignment(page: Page) {
  await askOwner(page, 'Set duties for employee E01 to outlet review')
  await expect(field(page, 'Review outlet shortages')).toBeChecked()
  await expect(field(page, 'Review bakery shortages')).not.toBeChecked()
  await review(page)
  await button(page, 'Cancel').click()
  await askOwner(page, 'Retire employee E01')
  await review(page)
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Disable the staff account')
  await expect(button(page, 'Confirm employee')).toHaveCount(0)
  await button(page, 'Cancel').click()
}

async function changeByPrompt(page: Page, command: string) {
  await askOwner(page, command)
  await review(page)
  await confirm(page)
  await expect(button(page, 'Review access E01')).toBeVisible()
}

test('EMP-002 correcting, retiring and restoring a person preserves previous versions without adding a login', async ({ page }) => {
  await employeePractice(page, async ({ store }) => {
    const before = await store.directory.read()
    await changeByPrompt(page, add)
    await askOwner(page, add)
    await expect(page.getByRole('main').getByRole('alert')).toContainText('employee code already exists')
    await changeByPrompt(page, 'Edit employee E01 named Asha Rao as Head baker')
    await changeByPrompt(page, 'Retire employee E01')
    expect((await store.workforce.read()).employees).toEqual([{ ...person, job: 'Head baker', active: false }])
    await changeByPrompt(page, 'Restore employee E01')
    const saved = await store.workforce.read()
    expect(saved.employees).toEqual([{ ...person, job: 'Head baker' }])
    expect(saved.history).toHaveLength(4)
    expect(saved.history[0].change).toEqual({ kind: 'employee', employee: person })
    expect(saved.directory).toEqual(before)
  })
})

for (const prompted of [false, true]) {
  test('EMP-002,003,007 add and assign a person via ' + (prompted ? 'offline prompts' : 'Staff on mobile'), async ({ page }) => {
    if (!prompted) await page.setViewportSize({ width: 375, height: 812 })
    await employeePractice(page, async team => {
      const { store } = team
      const directory = await store.directory.read()
      await positions(page, team, prompted)
      await draft(page, prompted)
      expect((await store.workforce.read()).employees).toEqual([])
      if (prompted) await retryApproval(page)
      else await confirm(page)
      await expect(button(page, 'Edit employee E01')).toBeVisible()
      expect((await store.workforce.read()).employees).toEqual([person])
      await link(page, prompted)
      if (prompted) await guardAssignment(page)
      await verifyAccess(page, prompted)
      const saved = await store.workforce.read()
      expect(saved.employees).toEqual([{ ...person, username: 'chef', duties: ['bakeryReview'] }])
      expect(saved.history.map(row => row.actor)).toEqual([owner, owner, owner])
      expect(saved.directory).toEqual(directory)
      if (!prompted) expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
    })
  })
}

test('EMP-004,007 stale directory changes and account switching invalidate an Owner review', async ({ page }) => {
  await employeePractice(page, async ({ store, barista }) => {
    await draft(page, true)
    const directory = await store.directory.read()
    await store.directory.save({
      username: 'chef', role: 'chef', active: true, operationId: randomUUID(), revision: directory.revision,
    }, owner)
    await confirm(page)
    await expect(button(page, 'Reload staff')).toBeVisible()
    await button(page, 'Reload staff').click()
    await expect(button(page, 'Add account')).toBeVisible()
    await draft(page, true)
    await button(page, 'Cancel').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await draft(page, true)
    await switchToBarista(page, barista)
    await expect(button(page, 'Confirm employee')).toHaveCount(0)
    await expect(page.getByRole('main')).not.toContainText(person.name)
    const endpoint = new URL(path, page.url()).href
    expect((await page.request.get(endpoint)).status()).toBe(403)
    expect((await page.request.put(endpoint, { data: {} })).status()).toBe(403)
    expect((await store.workforce.read()).revision).toBe(0)
  })
})

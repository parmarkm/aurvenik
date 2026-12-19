import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner, legalName, ownerPractice } from './company-fixture'
import { confirmProfile, field, profile } from './profile-fixture'
import { prepareSites } from './sites-fixture'

const account = {
  bank: 'Practice Bank', branch: 'Market Road', holder: legalName, number: '000023451234',
  ifsc: 'EXAM0001234', accountType: 'Current', collection: 'yes', payment: 'no',
}

async function image(page: Page, kind: string) {
  const sample = await page.context().newPage()
  await sample.setViewportSize({ width: 224, height: 160 })
  await sample.setContent('<p style="border:4px double green;padding:18px">Practice ' + kind + '</p>')
  const buffer = await sample.screenshot()
  await sample.close()
  return { name: 'sample.png', mimeType: 'image/png', buffer }
}

async function addImage(page: Page, kind: string, bankId?: string) {
  const title = 'Practice ' + kind
  await askOwner(page, 'Add ' + kind.toLowerCase())
  await expect(field(page, 'Document type')).toHaveValue(kind)
  await field(page, 'Document title').fill(title)
  if (bankId) await field(page, 'Related record').selectOption(bankId)
  await field(page, 'Company file').setInputFiles(await image(page, kind))
  await expect(profile(page).getByAltText('Selected attachment')).toBeVisible()
  await button(page, 'Review changes').press('Enter')
  await expect(profile(page)).toContainText(title)
  if (bankId) await expect(profile(page)).toContainText('Practice Bank · •••• 1234')
  await confirmProfile(page)
  await expect(profile(page)).toContainText(title)
}

test('PRO-006 private seal and payment QR images preserve public branding and mask bank details', async ({ page }) => {
  await ownerPractice(page, async store => {
    const { company } = await prepareSites(store)
    const initial = await store.settings.read()
    const id = randomUUID()
    const bank = await store.company.saveProfile({
      id, recordId: id, companyId: company.id, revision: 0, section: 'banks', values: account,
    }, 'fixture-owner')
    await addImage(page, 'Company seal')
    await addImage(page, 'Payment QR', bank.recordId)
    await expect(profile(page)).toContainText('Practice Bank · •••• 1234')
    await expect(profile(page)).not.toContainText(account.number)
    expect(await store.settings.read()).toEqual(initial)
    const snapshot = await store.company.profile()
    expect(snapshot.records).toMatchObject([
      bank, { values: { kind: 'Company seal' } }, { values: { kind: 'Payment QR', relatedId: bank.recordId } },
    ])
    expect(JSON.stringify(snapshot)).not.toContain('data:image/')
  })
})

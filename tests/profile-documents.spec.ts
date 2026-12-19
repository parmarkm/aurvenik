import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { expect, test, type Page, type Route } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner, legalName, ownerPractice } from './company-fixture'
import { confirmProfile, field, openProfile, profile } from './profile-fixture'
import { prepareSites } from './sites-fixture'

const cin = 'U15400MH2021PTC123456'
const pan = 'AAACE1234F'
const title = 'Practice incorporation'

async function certificate(page: Page, version = 1, company = legalName) {
  const sample = await page.context().newPage()
  const lines = [
    'Company Name: ' + company, 'CIN: ' + cin,
    'Date of Incorporation: 19/07/2021', 'PAN: ' + pan,
  ]
  if (version > 1) lines.push('Reissued copy')
  await sample.setContent('<pre style="font:36px/1.8 Arial;margin:50px">' + lines.join('\n') + '</pre>')
  const buffer = await sample.pdf({ width: '1300px', height: '520px' })
  await sample.close()
  return { name: 'certificate-' + version + '.pdf', mimeType: 'application/pdf', buffer }
}

async function attach(page: Page, version: number) {
  const file = await certificate(page, version)
  await field(page, 'Company file').setInputFiles(file)
  await expect(profile(page)).toContainText(file.name)
  await expect(button(page, 'Review changes')).toBeEnabled()
  await button(page, 'Review changes').press('Enter')
  await confirmProfile(page)
  await expect(profile(page)).toContainText(title)
  await expect(profile(page)).toContainText('Due for renewal')
  return file.buffer
}

async function rejectInvalidFile(page: Page) {
  await field(page, 'Company file').setInputFiles({
    name: 'invalid.pdf', mimeType: 'application/pdf', buffer: Buffer.from('Not a PDF'),
  })
  await expect(profile(page)).toContainText('Select a valid PDF.')
  await expect(button(page, 'Confirm changes')).toHaveCount(0)
}

async function checkFile(page: Page, version: number, expected: Buffer) {
  const incoming = page.waitForEvent('download', { timeout: 12_000 })
  await button(page, 'Download version ' + version).click()
  const download = await incoming
  const path = await download.path()
  expect(await readFile(path)).toEqual(expected)
}

test('PRO-006 retains both PDF versions and returns the original bytes after reload', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await ownerPractice(page, async store => {
    await prepareSites(store)
    await askOwner(page, 'Add company document')
    await field(page, 'Document type').selectOption({ label: 'Incorporation certificate' })
    await field(page, 'Document title').fill(title)
    const tomorrow = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(Date.now() + 86_400_000)
    await field(page, 'Valid through').fill(tomorrow)
    await rejectInvalidFile(page)
    const original = await attach(page, 1)
    await button(page, 'New version').press('Enter')
    const replacement = await attach(page, 2)
    await page.reload()
    await openProfile(page)
    await button(page, 'Documents').press('Enter')
    await button(page, 'Version history').press('Enter')
    await checkFile(page, 1, original)
    await checkFile(page, 2, replacement)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    expect((await store.company.profile()).revision).toBe(2)
  })
})

async function guardLocalReads(page: Page) {
  const origin = new URL(page.url()).origin
  const unexpected: string[] = []
  const guard = (route: Route) => {
    const request = route.request()
    if (request.method() === 'GET' && request.url().startsWith(origin + '/')) return route.continue()
    unexpected.push(request.url())
    return route.abort()
  }
  await page.route('**/*', guard)
  return async () => {
    expect(unexpected).toEqual([])
    await page.unroute('**/*', guard)
  }
}

async function extractOffline(page: Page) {
  const file = await certificate(page)
  const mismatch = await certificate(page, 1, 'Another Example Private Limited')
  const checkReads = await guardLocalReads(page)
  await field(page, 'Incorporation certificate').setInputFiles(mismatch)
  await expect(profile(page)).toContainText('does not match the saved legal name', { timeout: 20_000 })
  await expect(button(page, 'Open company draft')).toHaveCount(0)
  await button(page, 'Cancel').click()
  await button(page, 'Read incorporation certificate').click()
  await field(page, 'Incorporation certificate').setInputFiles(file)
  await button(page, 'Open company draft').click({ timeout: 20_000 })
  await expect(field(page, 'CIN')).toHaveValue(cin)
  await expect(field(page, 'PAN')).toHaveValue(pan)
  await expect(field(page, 'Incorporation date')).toHaveValue('2021-07-19')
  await expect(field(page, 'Abbreviation')).toHaveValue('EFP')
  await field(page, 'Abbreviation').fill('EFP Ltd')
  await button(page, 'Review changes').press('Enter')
  await expect(button(page, 'Confirm changes')).toBeEnabled()
  await checkReads()
}

test('PRO-006 certificate extraction preserves earlier details and requires review before saving', async ({ page }) => {
  await ownerPractice(page, async store => {
    const { company } = await prepareSites(store)
    await store.company.saveProfile({
      id: randomUUID(), companyId: company.id, recordId: company.id, revision: 0,
      section: 'details', values: { abbreviation: 'EFP' },
    }, 'fixture-owner')
    const before = await store.company.profile()
    await askOwner(page, 'Extract the company details from this incorporation certificate')
    await extractOffline(page)
    expect(await store.company.profile()).toEqual(before)
    await confirmProfile(page)
    expect(await store.company.profile()).toMatchObject({
      company, revision: 2, records: [{ section: 'details', values: { abbreviation: 'EFP Ltd', cin, pan } }],
    })
  })
})

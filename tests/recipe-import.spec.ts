import { createHash } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import type { StudioInput } from '../shared/studio'
import { button } from './batch-fixture'
import { askOwner } from './company-fixture'
import { field, switchToBarista, type Team } from './employee-fixture'
import { referenceFixture } from './referenceFixture'
import { actor, book, dialog, supplyPractice } from './supply-fixture'
import { openWorkspace } from './workspace'

const stage = ({ store, mapping }: Team) => store.studio.read(mapping.bakeryId, actor)
const main = (page: Page) => page.getByRole('main')
const api = '/api/studio'

async function upload(page: Page, source = referenceFixture()) {
  const buffer = Buffer.from(JSON.stringify(source))
  await field(page, 'Recipe package').setInputFiles({ name: 'practice.json', mimeType: 'application/json', buffer })
  const reply = page.waitForResponse(row => row.url().includes(api + '/preview?'))
  await button(page, 'Preview import').press('Enter')
  const response = await reply
  expect(response.request().headers()['content-type']).toBe('application/json')
  if (response.ok()) expect((await response.json()).digest).toBe(createHash('sha256').update(buffer).digest('hex'))
  return response
}

async function checkPreview(page: Page, team: Team) {
  await openWorkspace(page, 'Recipes')
  await button(page, 'Import').click()
  await expect(button(page, 'Preview import')).toBeDisabled()
  const invalid = referenceFixture()
  invalid.source.sha256 = '0'.repeat(64)
  expect((await upload(page, invalid)).ok()).toBe(false)
  await expect(main(page).getByRole('alert')).toBeVisible()
  await expect(button(page, 'Review import')).toHaveCount(0)
  expect((await upload(page)).ok()).toBe(true)
  await expect(main(page)).toContainText('1 new · 0 matched')
  await expect(main(page)).toContainText('1 unresolved')
  const cancelled = page.waitForResponse(row => row.request().method() === 'DELETE' && row.url().includes(api + '/preview/'))
  await button(page, 'Cancel preview').click()
  expect((await cancelled).ok()).toBe(true)
  expect(await stage(team)).toMatchObject({ revision: 0, references: [], drafts: [] })
}

async function review(page: Page, team: Team) {
  await askOwner(page, 'Check my R04 file for missing data.')
  expect((await upload(page)).ok()).toBe(true)
  const sku = page.getByRole('checkbox', { name: /NAF01V5/ })
  await sku.uncheck()
  await expect(button(page, 'Review import')).toBeDisabled()
  await sku.check()
  await page.getByText(/Material matches/).click()
  await field(page, 'Practice flour · M01').fill('ing-0001')
  await askOwner(page, 'Prepare F01 for import')
  await expect(main(page)).toContainText('0 unresolved')
  await button(page, 'Review import').click()
  await expect(dialog(page)).toContainText('NAF01V5')
  await button(page, 'Back to edit').click()
  await expect(field(page, 'Practice flour · M01')).toHaveValue('ING-0001')
  await button(page, 'Review import').click()
  expect((await stage(team)).references).toHaveLength(0)
}

async function recover(page: Page, team: Team) {
  const attempts: StudioInput[] = []
  await page.route('**' + api, async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    attempts.push(route.request().postDataJSON())
    if (attempts.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort('connectionreset')
  })
  await button(page, 'Confirm').press('Enter')
  await button(page, 'Retry confirmation').click()
  await expect(dialog(page)).toHaveCount(0)
  await page.unroute('**' + api)
  expect(attempts[0]).toMatchObject({ change: { action: 'commitReference', skus: ['NAF01V5'], mappings: { M01: 'ING-0001' } } })
  expect(attempts).toEqual([attempts[0], attempts[0]])
  expect(await stage(team)).toMatchObject({ revision: 1, references: [{ id: attempts[0].operationId, scope: 'sample' }] })
  return attempts[0].operationId
}

async function guide(page: Page, team: Team, id: string) {
  await page.reload()
  await openWorkspace(page, 'Recipes')
  await button(page, 'Recipe library').click()
  await button(page, 'Open reference').click()
  await expect(main(page)).toContainText('Source coverage · 1 imported · 0 need review')
  await field(page, 'Search guide').fill('23')
  await expect(main(page)).toContainText('Original page 23 · PDF page 16')
  await askOwner(page, 'Open the F01 cream instructions')
  await expect(field(page, 'Search guide')).toHaveValue('cream')
  await expect(page.getByText('Cream training method', { exact: true })).toBeVisible()
  await expect(main(page)).toContainText('Original page 41 · PDF page 34')
  const { pdf } = await team.store.studio.reference(id, actor)
  await expect(page.getByRole('link', { name: 'Open PDF' })).toHaveAttribute('href', api + '/files/' + pdf + '#page=34')
  const image = page.getByAltText('Design sheet')
  await expect.poll(() => image.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBe(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await button(page, 'Review as draft').click()
  await button(page, 'Check pick').click()
  await expect(main(page).getByRole('cell', { name: '500 mg', exact: true }).first()).toBeVisible()
  await button(page, 'Cancel edit').click()
}

async function compare(page: Page, team: Team, id: string) {
  await askOwner(page, 'Compare R04 with my sample')
  await expect(page.getByRole('heading', { name: 'Compare with the sample' })).toBeVisible()
  expect((await upload(page, referenceFixture(true))).ok()).toBe(true)
  await expect(main(page)).toContainText('0 new · 1 matched')
  await button(page, 'Review import').click()
  await button(page, 'Confirm').click()
  await expect(dialog(page)).toHaveCount(0)
  await button(page, 'Open reference').first().click()
  await page.getByText('Source coverage · 1 imported · 1 need review').click()
  await expect(main(page)).toContainText('NAF01V5 · Check material matches for M01.')
  const { references } = await stage(team)
  expect(references).toMatchObject([{ id, scope: 'sample' }, { scope: 'full' }])
  expect(new Set(references.flatMap(row => row.skus))).toEqual(new Set(['NAF01V5']))
  for (const card of references) {
    const guide = await team.store.studio.reference(card.id, actor)
    expect(guide.pages.find(row => row.page === 41)?.pdfPage).toBe(card.id === id ? 34 : 41)
  }
}

async function denied(page: Page, team: Team, id: string) {
  const { pdf } = await team.store.studio.reference(id, actor)
  await switchToBarista(page, team.barista)
  await expect(main(page)).not.toContainText('Practice canopy')
  await button(page, 'Ask AI').click()
  await field(page, 'AI request').fill('Open the F01 cream instructions')
  await button(page, 'Ask').click()
  await expect(dialog(page).getByRole('alert')).toContainText(/cannot perform|does not have access/)
  for (const path of ['', '/reference/' + id, '/files/' + pdf]) {
    expect((await page.request.get(new URL(api + path, page.url()).href)).status()).toBe(403)
  }
}

test('RCP-05,06,20,18 manual and local reference import, cancellation, retry, upgrade and denial', async ({ page }) => {
  await supplyPractice(page, async team => {
    const before = await book(team)
    await page.setViewportSize({ width: 375, height: 812 })
    await checkPreview(page, team)
    await review(page, team)
    const id = await recover(page, team)
    await guide(page, team, id)
    await page.setViewportSize({ width: 1380, height: 900 })
    await compare(page, team, id)
    expect((await book(team)).entries).toEqual(before.entries)
    expect(await stage(team)).toMatchObject({ drafts: [], trials: { runs: [], releases: [] } })
    await denied(page, team, id)
  })
})

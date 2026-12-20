import { expect, test, type Page } from '@playwright/test'
import type { StudioService } from '../server/ports/studio'
import { button } from './batch-fixture'
import { askOwner, ownerPractice } from './company-fixture'
import { field } from './employee-fixture'
import { confirm } from './recipe-run-fixture'
import { referenceFixture } from './referenceFixture'
import { owner, referenceInput, setupStudio, studioFormula, studioInput } from './studioFixture'
import { choice } from './supply-fixture'

async function seed(studio: StudioService, siteId: string) {
  const source = referenceFixture()
  const preview = await studio.preview(Buffer.from(JSON.stringify(source)), siteId, owner)
  const receipt = await studio.save(referenceInput(siteId, preview), owner)
  const draft = await studio.save(studioInput(siteId, receipt.revision, {
    action: 'saveDraft', formula: studioFormula('NAF01V5'), expected: 0, referenceId: receipt.id, reason: 'Test only',
  }), owner)
  await studio.save(studioInput(siteId, draft.revision, {
    action: 'startTrial', draftId: draft.id, draftRevision: 1, stage: 'T01', load: 'Control', branch: 'A', change: 'Practice',
  }), owner)
}

async function worksheet(page: Page) {
  await askOwner(page, 'Open trial worksheets')
  const cell = field(page, 'Notes · 1 · cream_001')
  await expect(cell).toHaveValue('')
  await cell.fill('0')
  await button(page, 'Review worksheet').press('Enter')
  await confirm(page, 'Process · 1')
  await page.reload()
  await askOwner(page, 'Open trial worksheets')
  await expect(cell).toHaveValue('0')
  await cell.fill('N/A · no icing')
  await field(page, 'Reason for this correction').fill('Test correction')
  await button(page, 'Review worksheet').click()
  await confirm(page, 'Test correction')
}

async function weigh(page: Page) {
  await choice(page, 'Record section').selectOption('weighing')
  await choice(page, 'Ingredient target').selectOption('flour')
  await choice(page, 'Result').selectOption('Pass')
  await field(page, 'Actual reading or observation').fill('501 mg')
  await button(page, 'Review observation').click()
  await confirm(page, '501 mg')
}

async function landscape(page: Page) {
  await page.evaluate(() => {
    window.print = () => document.body.append(document.querySelector('.trial-print')!.cloneNode(true))
  })
  await button(page, 'Print trial record').click()
  await page.emulateMedia({ media: 'print' })
  const copy = page.locator('.trial-print')
  await expect(copy).toContainText('V001')
  await expect(copy).toContainText('501 mg')
  await expect(copy).toContainText('N/A · no icing')
  const pdf = await page.pdf({ preferCSSPageSize: true })
  expect(pdf.toString('latin1')).toMatch(/\/MediaBox\s*\[0 0 84[12](\.\d+)? 59[45]/)
}

test('RCP-08 imported worksheet correction, weighing and private landscape print', async ({ page }) => {
  await ownerPractice(page, async store => {
    const { studio, siteId } = await setupStudio(store)
    await seed(studio, siteId)
    await worksheet(page)
    await weigh(page)
    await landscape(page)
    const { trials } = await studio.read(siteId, owner)
    expect(trials.runs[0].observations).toMatchObject([
      { worksheet: { instance: '1', fields: { cream_001: '0' } } },
      { worksheet: { instance: '1', fields: { cream_001: 'N/A · no icing' } }, correction: 'Test correction' },
      { ingredientId: 'flour', actual: '501 mg' },
    ])
  })
})

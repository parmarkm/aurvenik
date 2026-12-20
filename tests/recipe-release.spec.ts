import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner, ownerPractice } from './company-fixture'
import { field } from './employee-fixture'
import { confirm, retry } from './recipe-run-fixture'
import { confirmed, operator, type Operator } from './releaseFixture'
import { baker, owner, setupStudio, studioFormula } from './studioFixture'
import { choice } from './supply-fixture'
import { openWorkspace } from './workspace'

async function rehearse(op: Operator) {
  const draftId = await op.save(baker, { action: 'saveDraft', expected: 0, reason: 'Practice', formula: studioFormula() })
  const first = await confirmed(op, draftId, 'T01')
  const full = await confirmed(op, draftId, 'T06')
  const independent = await confirmed(op, draftId, 'T07')
  return { first, full, independent }
}

async function select(page: Page, runs: Awaited<ReturnType<typeof rehearse>>) {
  await openWorkspace(page, 'Recipes')
  await button(page, 'Trials').click()
  await button(page, 'Open V001').press('Enter')
  await button(page, 'Final SOP').press('Enter')
  const proposal = button(page, 'Review proposed SOP')
  await expect(page.getByText('Choose three distinct physical batches.')).toBeVisible()
  await expect(proposal).toBeDisabled()
  await choice(page, 'Supporting trial 1').selectOption(runs.full.runId)
  await choice(page, 'Supporting trial 2').selectOption(runs.independent.runId)
  await expect(proposal).toBeDisabled()
  for (const angle of ['top', 'side', 'cut']) await field(page, 'V001 · Practice ' + angle).check()
  await proposal.click()
  await confirm(page, 'V001 + V002 + V003')
}

async function approve(page: Page) {
  const attest = field(page, owner.username + ' · I have reviewed these exact instructions and evidence')
  await attest.check()
  await button(page, 'Sign quality review').press('Enter')
  await confirm(page, 'Sign quality review')
  await askOwner(page, 'Prepare V001 for production approval')
  await expect(attest).not.toBeChecked()
  await attest.check()
  await button(page, 'Approve as production recipe').click()
  await retry(page, 'promoteTrial')
  await expect(button(page, 'Print A4 SOP')).toBeVisible()
}

async function print(page: Page) {
  await page.evaluate(() => {
    window.print = () => {
      const copy = document.querySelector('.trial-print')!.cloneNode(true)
      document.body.append(copy)
    }
  })
  await button(page, 'Print A4 SOP').click()
  await page.emulateMedia({ media: 'print' })
  const sheet = page.locator('.trial-print')
  await expect(page.locator('#root')).toBeHidden()
  await expect(sheet.locator('img')).toHaveCount(3)
  for (const phrase of ['P001', 'V001', '500 mg', 'Gluten', 'Final check sheet', '35.4 mm', 'Cold van']) {
    await expect(sheet).toContainText(phrase)
  }
  for (const hidden of ['Guest panel', 'Costs', 'Report a defect', 'Withdraw SOP']) await expect(sheet).not.toContainText(hidden)
  const width = await sheet.locator('figcaption + div').evaluate(node => node.getBoundingClientRect().width)
  expect(width * 25.4 / 96).toBeCloseTo(35.4, 1)
  const pdf = await page.pdf({ preferCSSPageSize: true })
  expect(pdf.toString('latin1')).toMatch(/\/MediaBox\s*\[0 0 59[45](\.\d+)? 84[12]/)
  await sheet.evaluate(node => node.remove())
  await page.emulateMedia({ media: 'screen' })
}

async function inspect(page: Page) {
  await page.reload()
  await page.setViewportSize({ width: 320, height: 760 })
  await askOwner(page, 'Which trial produced P001?')
  await expect(button(page, 'Open V001')).toBeVisible()
  await expect(button(page, 'Open V003')).toBeVisible()
  const overflow = await page.getByRole('main').evaluate(el => el.scrollWidth - el.clientWidth)
  expect(overflow).toBeLessThanOrEqual(1)
  await page.getByText('Report a defect', { exact: true }).click()
  await field(page, 'Observed defect').fill('Box too tight')
  await button(page, 'Review defect').click()
  await confirm(page, 'Box too tight')
  await askOwner(page, 'Prepare withdrawal of this SOP')
  await field(page, 'Reason for withdrawal').fill('Review box size')
  await button(page, 'Review withdrawal').click()
  await confirm(page, 'Review box size')
  await expect(page.getByText(/Withdrawn by fixture-owner/)).toBeVisible()
}

test('RCP-12–16,19 reviewed kitchen release, private A4 reprint and phone history', async ({ page }) => {
  await ownerPractice(page, async store => {
    const { studio, siteId } = await setupStudio(store)
    const op = operator(studio, siteId)
    await select(page, await rehearse(op))
    await approve(page)
    const prior = await op.read()
    await print(page)
    await print(page)
    expect((await op.read()).revision).toBe(prior.revision)
    await inspect(page)
    const { trials } = await op.read()
    expect(trials.releases).toMatchObject([{
      review: prior.trials.releases[0].review, withdrawal: { reason: 'Review box size' }, defects: [{ reason: 'Box too tight' }],
    }])
    expect((await store.supply.read(owner)).entries).toEqual([])
  })
})

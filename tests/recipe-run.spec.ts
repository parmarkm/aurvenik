import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner } from './company-fixture'
import { field, owner, type Team } from './employee-fixture'
import { action, author, confirm, correction, photo, retry, shot, sku } from './recipe-run-fixture'
import { actor, book, choice, dialog, fitsPhone, supplyPractice } from './supply-fixture'
import { openWorkspace } from './workspace'

const state = ({ store, mapping }: Team) => store.studio.read(mapping.bakeryId, actor)

async function start(page: Page, team: Team) {
  await button(page, 'Start trial').click()
  const draft = await choice(page, 'Recipe draft').inputValue()
  await expect(choice(page, 'Purpose')).toHaveValue('T01')
  await button(page, 'Review trial').click()
  await expect(dialog(page)).toContainText('Freeze these targets')
  await button(page, 'Back to edit').click()
  expect((await state(team)).trials.runs).toEqual([])
  await page.reload()
  await askOwner(page, 'Prepare T01 for ' + sku)
  await expect(choice(page, 'Recipe draft')).toHaveValue(draft)
  await expect(choice(page, 'Purpose')).toHaveValue('T01')
  await page.getByRole('textbox', { name: 'Single change or purpose' }).fill('Simulated control batch')
  await button(page, 'Review trial').click()
  await retry(page, 'startTrial')
  await expect(page.getByRole('heading', { name: /Practice cup.*V001/ })).toBeVisible()
  expect((await state(team)).trials.runs).toMatchObject([{
    draftId: draft, draftRevision: 2, version: 'V001', stage: 'T01', observations: [],
  }])
}

async function observe(page: Page) {
  await button(page, 'Next step').click()
  await expect(page.getByRole('heading', { name: action })).toBeVisible()
  await expect(page.getByText('Target · 00:02:00')).toBeVisible()
  await button(page, 'Start timer').press('Enter')
  await button(page, 'Pause timer').click()
  await choice(page, 'Result').selectOption('Fail')
  await field(page, 'Actual reading or observation').fill('Probe above limit')
  await field(page, 'Deviation, corrective action or reason for N/A').fill(correction)
  await page.getByText('Machine and stage readings').click()
  await field(page, 'Probe °C').fill('7')
  await photo(page)
  await expect(field(page, 'Actual reading or observation')).toHaveValue('Probe above limit')
  await button(page, 'Review observation').click()
  await fitsPhone(page)
  await confirm(page, correction)
  await expect(page.getByText(/Critical failure\. Isolate this batch/)).toBeVisible()
}

async function reopen(page: Page, team: Team) {
  const { trials, evidence } = await state(team)
  const [run] = trials.runs
  expect(evidence).toMatchObject([{ caption: shot, source: 'Practice picker', crop: 'square', batchId: run.batchId }])
  const stepId = run.formula.steps[1].id
  expect(run.observations).toMatchObject([{ stepId, operator: owner, result: 'Fail', photos: [evidence[0].id], correction }])
  await page.reload()
  await openWorkspace(page, 'Recipes')
  await button(page, 'Trials').click()
  await field(page, 'Product, SKU, chef or batch').fill(run.batchId)
  await button(page, 'Open V001').press('Enter')
  await expect(choice(page, 'Method step')).toHaveValue(stepId)
  await expect(page.getByText('Practice target 4 °C', { exact: true }).last()).toBeVisible()
  const reading = page.getByRole('article').filter({ hasText: 'Probe above limit' })
  await expect(reading).toContainText(correction)
  await expect(reading).toContainText(owner)
  await expect(reading.getByAltText(shot)).toBeVisible()
  const main = page.getByRole('main')
  expect(await main.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1)
}

async function revise(page: Page) {
  await button(page, 'Outcome').click()
  await choice(page, 'Outcome').selectOption('Pass')
  await expect(button(page, 'Review decision')).toBeDisabled()
  await choice(page, 'Outcome').selectOption('Revise')
  await field(page, 'Reason, fault and likely cause').fill('Warm mixing bowl')
  await field(page, 'Next action or single change').fill('Chill the bowl')
  await field(page, 'Responsible person').fill(owner)
  await field(page, 'Due date').fill('2027-01-04')
  await field(page, 'Isolation, lots, time, action and disposition').fill('Test lot isolated and discarded at 10:30')
  await field(page, 'I attest to this outcome as ' + owner).check()
  await button(page, 'Review decision').click()
  await confirm(page, 'Revise')
  await expect(page.getByText('Revise · Locked')).toBeVisible()
  await button(page, 'Prepare revision').click()
  await expect(field(page, 'Change reason')).toHaveValue('Chill the bowl')
}

async function repeat(page: Page, team: Team) {
  await askOwner(page, 'Repeat V001 at full load')
  await expect(choice(page, 'Purpose')).toHaveValue('T06')
  await expect(choice(page, 'Test load')).toHaveValue('Full load')
  await page.getByRole('textbox', { name: 'Single change or purpose' }).fill('Simulated repeat')
  await button(page, 'Review trial').click()
  await confirm(page, 'T06')
  await expect(page.getByText('No saved observations yet.')).toBeVisible()
  await expect(page.getByAltText(shot)).toHaveCount(0)
  const { trials } = await state(team)
  const [first, second] = trials.runs
  expect(trials.runs).toHaveLength(2)
  expect(first.decision).toMatchObject({ outcome: 'Revise', responsible: owner })
  expect(second).toMatchObject({ parentId: first.id, specHash: first.specHash, stage: 'T06', version: 'V002', observations: [] })
  expect(second.batchId).not.toEqual(first.batchId)
  expect(second.decision).toBeUndefined()
}

test('RCP-01,02,03,04,07,08,11,17 manual draft, local trial prompt, failure photo, recovery and repeat', async ({ page }) => {
  await supplyPractice(page, async team => {
    const stock = await book(team)
    const menu = await team.store.menu.read()
    await author(page)
    await start(page, team)
    await page.setViewportSize({ width: 375, height: 812 })
    await observe(page)
    await reopen(page, team)
    await page.setViewportSize({ width: 1366, height: 850 })
    await revise(page)
    await repeat(page, team)
    expect((await book(team)).entries).toEqual(stock.entries)
    expect(await team.store.menu.read()).toEqual(menu)
  })
})

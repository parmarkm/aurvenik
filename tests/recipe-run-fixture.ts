import { expect, type Page } from '@playwright/test'
import type { StudioInput } from '../shared/studio'
import { button } from './batch-fixture'
import { askOwner } from './company-fixture'
import { field } from './employee-fixture'
import { choice, dialog } from './supply-fixture'
import { openWorkspace } from './workspace'

export const sku = 'CHECK500'
export const shot = 'Practice probe after mixing'
export const action = 'Measure the practice cream'
export const correction = 'Discard sample and repeat with a chilled bowl'

export async function confirm(page: Page, contains: string) {
  await expect(dialog(page)).toContainText(contains)
  await button(page, 'Confirm').press('Enter')
  await expect(dialog(page)).toHaveCount(0)
}

export async function retry(page: Page, action: string) {
  const sent: StudioInput[] = []
  const route = '**/api/studio'
  await page.route(route, async request => {
    if (request.request().method() !== 'PUT') return request.continue()
    sent.push(request.request().postDataJSON())
    if (sent.length > 1) return request.continue()
    expect((await request.fetch()).ok()).toBe(true)
    await request.abort('connectionreset')
  })
  await button(page, 'Confirm').click()
  await button(page, 'Retry confirmation').press('Enter')
  await expect(dialog(page)).toHaveCount(0)
  await page.unroute(route)
  expect(sent[0].change.action).toBe(action)
  expect(sent).toEqual([sent[0], sent[0]])
}

async function ingredients(page: Page) {
  await button(page, 'Ingredients').click()
  await button(page, 'Add ingredient').click()
  await field(page, 'Component').fill('Cream')
  await field(page, 'Ingredient').fill('Practice stabiliser')
  await field(page, 'Prepared amount (g)').fill('500 mg')
  await button(page, 'Check pick').click()
  const row = page.getByRole('row').filter({ hasText: 'Practice stabiliser' })
  await expect(row).toContainText('500 mg')
  await expect(row).toContainText('Unknown')
  await button(page, 'Ingredients').click()
  await askOwner(page, 'Show raw requirements for ' + sku)
  await expect(row).toContainText('500 mg')
  await field(page, 'Estimate yield (units)').fill('2')
  await expect(row.getByRole('cell').first()).toHaveText('1 g')
}

async function method(page: Page) {
  const text = (name: string) => page.getByRole('textbox', { name, exact: true })
  await button(page, 'Method').click()
  await button(page, 'Add step').click()
  await text('Action').fill('Prepare a clean bowl')
  await button(page, 'Add step').click()
  await text('Step or component').fill('Cream')
  await text('Action').fill(action)
  await text('Target and temperature').fill('Practice target 4 °C')
  await text('Corrective action').fill('Stop and isolate the test batch')
  await page.getByRole('spinbutton', { name: 'Timer (seconds)' }).fill('120')
  await page.getByRole('checkbox', { name: 'Critical safety check' }).check()
}

export async function author(page: Page) {
  await openWorkspace(page, 'Recipes')
  await button(page, 'Recipe library').press('Enter')
  await button(page, 'New recipe').press('Enter')
  await field(page, 'Working name').fill('Practice cup')
  await field(page, 'Internal SKU').fill(sku)
  await field(page, 'Dietary status').fill('Eggless')
  await field(page, 'Unit weight (g)').fill('500')
  await field(page, 'Safety limits and stops').fill('Practice only. Stop on a failed check.')
  await ingredients(page)
  await method(page)
  await button(page, 'Save draft').click()
  await confirm(page, sku)
  await button(page, 'Open draft').click()
  await button(page, 'Programme').click()
  await expect(field(page, 'Oven model or Off')).toHaveValue('Off')
  await expect(field(page, 'Proofer, alternative or Off')).toHaveValue('Off')
  await field(page, 'Calibration check').fill('Check reference probe')
  await field(page, 'Change reason').fill('Calibrate before mixing')
  await button(page, 'Save programme').click()
  await confirm(page, sku)
  await expect(button(page, 'Start trial')).toBeEnabled()
}

async function sampleFile(page: Page) {
  const sample = await page.context().newPage()
  try {
    await sample.setViewportSize({ width: 260, height: 180 })
    await sample.setContent('<p style="border:3px solid black">PRACTICE · PROBE 7 °C</p>')
    return { name: 'sample.png', mimeType: 'image/png', buffer: await sample.screenshot() }
  } finally { await sample.close() }
}

export async function photo(page: Page) {
  await button(page, 'Add photo').click()
  const picker = field(page, 'Choose file')
  await picker.setInputFiles({ name: 'practice.heic', mimeType: 'image/heic', buffer: Buffer.from('test') })
  await expect(dialog(page).getByRole('alert')).toContainText('HEIC')
  await expect(button(page, 'Review attachment')).toBeDisabled()
  await picker.setInputFiles(await sampleFile(page))
  await field(page, 'Caption').fill(shot)
  await field(page, 'Source').fill('Practice picker')
  await choice(page, 'Crop').selectOption('square')
  await button(page, 'Review attachment').click()
  await retry(page, 'attachEvidence')
  await expect(field(page, 'Include ' + shot)).toBeChecked()
  const img = page.getByAltText(shot)
  await expect.poll(() => img.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBe(180)
}

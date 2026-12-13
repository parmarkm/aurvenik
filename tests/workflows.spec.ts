import { openWorkspace } from './workspace'
import { expect, test, type Page } from '@playwright/test'
import { defaultSettings } from '../shared/settings'
import { evaluations, type EvaluationId } from '../shared/evaluations'

const endpoint = '**/api/assistant/check'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function setup(page: Page) {
  const ai = { ...defaultSettings.ai, enabled: true, model: 'default', catalog: 'info' }
  await page.route('**/api/settings', route => route.fulfill({ json: { ...defaultSettings, ai } }))
  await page.goto('/')
  await button(page, 'Add Cappuccino').click()
  await openWorkspace(page, 'Settings')
  await button(page, 'AI').click()
  await page.getByText('Test AI workflows').click()
}

test('the operator can test one workflow or run a sequence and see a mismatched result', async ({ page }) => {
  const ids: EvaluationId[] = []
  await page.route(endpoint, route => {
    const { id } = route.request().postDataJSON()
    ids.push(id)
    return route.fulfill({ json: { id, passed: id !== 'menu', detail: 'Unexpected menu proposal.' } })
  })
  await setup(page)
  expect(ids).toEqual([])
  await expect(page.getByText('Send these 12 sample prompts')).toBeVisible()
  for (const name of ['Route an order', 'Assign a barcode', 'Plan a batch', 'Preview a kitchen ticket']) {
    await expect(button(page, 'Test ' + name)).toBeEnabled()
  }
  await button(page, 'Test Adjust a recipe').click()
  await expect(page.getByText('1 passed · 0 failed')).toBeVisible()
  await button(page, 'Run all checks').click()
  await expect(page.getByText('11 passed · 1 failed')).toBeVisible()
  await expect(page.getByText('Unexpected menu proposal.')).toBeVisible()
  expect(ids).toEqual(['recipe', ...evaluations.map(item => item.id)])
  await button(page, 'Point of sale').click()
  await expect(page.getByRole('complementary')).toContainText('₹120')
})

test('a stop request waits for the current sample without sending more prompts', async ({ page }) => {
  const ids: string[] = []
  let release = () => {}
  const waiting = new Promise<void>(resolve => { release = resolve })
  await page.route(endpoint, async route => {
    const { id } = route.request().postDataJSON()
    ids.push(id)
    await waiting
    await route.fulfill({ json: { id, passed: true, detail: 'OK' } })
  })
  await setup(page)
  await button(page, 'Run all checks').click()
  await button(page, 'Stop after this check').click()
  release()
  await expect(page.getByText('1 passed · 0 failed')).toBeVisible()
  expect(ids).toEqual(['order'])
})

test('an API outage stops the run and leaves mobile controls available', async ({ page }) => {
  await page.setViewportSize({ width: 350, height: 740 })
  let calls = 0
  await page.route(endpoint, route => {
    calls++
    return route.fulfill({ status: 503, json: { message: 'Check the connection.' } })
  })
  await setup(page)
  await button(page, 'Run all checks').click()
  await expect(page.getByText('Check the connection.')).toBeVisible()
  await expect(button(page, 'Test Take an order')).toBeEnabled()
  expect(calls).toBe(1)
  await page.getByLabel('Port').fill('5005')
  await expect(button(page, 'Run all checks')).toHaveCount(0)
})

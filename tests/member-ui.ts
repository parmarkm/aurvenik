import { expect, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { compare, fits } from './billing-ui'

export const modal = (page: Page) => page.getByRole('dialog')
export const member = (page: Page) => button(page, 'Member')
export const card = 'NUARK-A7K92P'
export const prompt = 'Find a member for this order.'
export const endpoint = '**/api/checkout/member'

export async function add(page: Page) {
  await button(page, 'Add Cappuccino').click()
  await expect(member(page)).toBeEnabled()
}

export async function permission(page: Page) {
  await expect(modal(page).getByRole('textbox')).toHaveCount(0)
  await modal(page).getByRole('checkbox', { name: /permission/ }).check()
  await fits(page)
}

export async function find(page: Page, method: string, value = card) {
  await permission(page)
  await button(page, method).click()
  const field = modal(page).getByRole('textbox')
  await field.pressSequentially(value)
  await field.press('Enter')
}

export async function view(page: Page) {
  await compare(page, ['NUARK-•••92P', 'Family member', 'Active membership'], modal(page))
  await expect(modal(page).getByRole('textbox')).toHaveCount(0)
  await expect(modal(page)).not.toContainText(card)
  await expect(modal(page)).not.toContainText(/Simran|Oat milk|17.5%/)
  return modal(page).innerText()
}

export async function confirm(page: Page) {
  await button(page, 'Verify member').press('Enter')
  await expect(modal(page)).toContainText('Membership verified')
  await button(page, 'Back to basket').click()
}

export async function noTrace(page: Page) {
  const saved = await page.evaluate(() => JSON.stringify([sessionStorage, localStorage, location.href]))
  expect(saved).not.toMatch(/NUARK-A7K92P|NUARK-•••92P|555.?0103|P4M8CX|Simran|Oat milk/)
}

export function observe(page: Page) {
  const calls: string[] = []
  page.on('request', req => {
    if (!req.url().endsWith('/api/checkout/member')) calls.push(req.url() + ' ' + req.postData())
  })
  return calls
}

export async function openCart(page: Page) {
  const cart = page.getByRole('button', { name: /View order/ })
  if (await cart.isVisible()) await cart.click()
  await member(page).click()
}

export async function delayReply(page: Page) {
  let deliver!: () => void
  const delayed = new Promise<void>(resolve => { deliver = resolve })
  await page.route(endpoint, async route => {
    const response = await route.fetch()
    await delayed
    await route.fulfill({ response })
  }, { times: 1 })
  return deliver
}

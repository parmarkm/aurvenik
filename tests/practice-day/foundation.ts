import { expect, type Page } from '@playwright/test'
import type { openStore } from '../../server/store'
import { cartCode } from '../../shared/cartPrompt'
import { button } from '../batch-fixture'
import { ask, prepare, start } from './setup'

type Store = Awaited<ReturnType<typeof openStore>>
const done = async (page: Page) => button(page, 'Done').click()

export async function bake(chef: Page, store: Store, advance: (time: string) => void) {
  await prepare(chef)
  await start(chef)
  await done(chef)
  await ask(chef, 'Set batch #1 stage to proofing')
  await button(chef, 'Update production').click()
  await expect(chef.getByText(/Proofing · Expected/)).toBeVisible()
  await done(chef)
  expect((await store.dashboard.read(true)).batches[0]).toMatchObject({ stage: 'Proofing', produced: 0 })
  advance('09:30')
  await ask(chef, 'Record 10 units completed for batch #1, expiry +1 day')
  await button(chef, 'Confirm output').click()
  await expect(chef.getByRole('dialog')).toContainText('10 produced in the bakery')
  await done(chef)
  await ask(chef, 'Print batch label #1')
  const label = chef.locator('[data-print-ticket]')
  await expect(label).toContainText('P000001')
  await expect(label).toContainText('16 Dec 2026')
  await expect(label).toContainText('Flour')
  await done(chef)
}

export async function deliver(chef: Page, cashier: Page, store: Store) {
  await ask(chef, 'Dispatch pieces 1, 2, 3 from batch 1')
  await button(chef, 'Confirm dispatch').click()
  await expect(chef.getByRole('dialog')).toContainText('3 in transit')
  await chef.getByLabel('Units sent to outlet').fill('4')
  await button(chef, 'Confirm dispatch').click()
  await expect(chef.getByRole('dialog')).toContainText('7 in transit')
  await done(chef)
  await expect(button(cashier, 'Add Practice Loaf')).toBeDisabled()
  await accept(cashier, 'pieces 1, 3 from dispatch 1', 2)
  expect((await store.dashboard.read(true)).batches[0]).toMatchObject({ bakery: 3, transit: 5, availableOutlet: 2 })
  await accept(cashier, '4 units from dispatch 2', 6)
  await accept(cashier, 'piece 2 from dispatch 1', 7)
  await button(cashier, 'Point of sale').click()
  await expect(button(cashier, 'Add Practice Loaf')).toContainText('10 available · 7 outlet · 3 bakery')
}

async function accept(cashier: Page, selection: string, total: number) {
  await ask(cashier, 'Receive ' + selection + ' of batch 1')
  await button(cashier, 'Confirm outlet receipt').click()
  await expect(cashier.getByRole('dialog')).toContainText(total + ' available to sell at outlet')
  await done(cashier)
}

export async function interruptedSale(cashier: Page, store: Store) {
  const scan = cashier.getByLabel('Search menu')
  for (let n = 1; n <= 5; n++) {
    await scan.fill('P000001')
    await scan.press('Enter')
    await expect(cashier.getByRole('complementary')).toContainText('P000001 × ' + n)
  }
  await expect(button(cashier, 'Charge')).toBeEnabled()
  const replacement = await cashier.context().newPage()
  const url = cashier.url()
  await cashier.close()
  await replacement.goto(url)
  const [cart] = await store.carts.list({ username: 'barista', admin: false })
  expect(cart.allocation).toMatchObject([{ batch: 1, quantity: 5 }])
  await ask(replacement, 'Recover cart ' + cartCode(cart.orderId))
  await button(replacement, 'Confirm recovery').click()
  await expect(replacement.getByRole('complementary')).toContainText('P000001 × 5')
  await button(replacement, 'Charge').click()
  await button(replacement, 'Confirm cash').click()
  await expect(replacement.getByRole('dialog')).toContainText('₹300')
  await button(replacement, 'New order').click()
  expect((await store.today()).sales).toMatchObject([{ operationId: cart.orderId, total: 30000 }])
  return replacement
}

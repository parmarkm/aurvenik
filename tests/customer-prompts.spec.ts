import { expect, test } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner as ask } from './company-fixture'
import { disclose, findCustomer, saveCustomer } from './customer-ui'
import { customerInput, customerLookup, customerOwner } from './customerFixture'
import { employeePractice, field, switchToBarista } from './employee-fixture'

test('CUS-01/03 · the Barista can find and edit a consenting profile while preserving the active order', async ({ page }) => {
  await employeePractice(page, async ({ store, barista }) => {
    const original = await store.customers.save(customerInput(), customerOwner)
    await switchToBarista(page, barista)
    await button(page, 'Add Cappuccino').click()
    await ask(page, 'Find this consenting customer')
    await findCustomer(page)
    await expect(button(page, 'Edit customer')).toBeVisible()
    await expect(button(page, 'Review erasure')).toHaveCount(0)
    await expect(page.getByRole('dialog')).not.toContainText(original.profile.name)
    await button(page, 'Close').click()
    await ask(page, 'Edit customer')
    await findCustomer(page)
    await disclose(page, 'edit')
    await field(page, 'Customer name').fill('Updated Visitor')
    await saveCustomer(page)
    await button(page, 'Continue as walk-in').click()
    await expect(button(page, 'Remove Cappuccino')).toBeVisible()
    await expect(button(page, 'Customer')).toContainText('Walk-in')
    const saved = await store.customers.lookup(customerLookup(original), customerOwner)
    expect(saved.customer).toMatchObject({ actor: 'sam', revision: 2, profile: { name: 'Updated Visitor' } })
    expect(saved.orders).toEqual([])
  })
})

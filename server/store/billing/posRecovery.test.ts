import { payReviewed, reviewed } from '../../../tests/cleared-sale'
import { cp, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, onTestFinished } from 'vitest'
import { billingClock, billingOwner as owner } from '../../../tests/billingFixture'
import { customerInput } from '../../../tests/customerFixture'
import { cashier, order, practice } from '../../../tests/posSetup'
import { privacyNotice } from '../../../shared/customers'
import { openStore } from '../index'

async function prepare(path: string) {
  const { store, approve, propose, pos } = await practice(path)
  try {
    await store.settings.write('receipt', { showContact: true, footer: 'Approved footer' })
    await approve()
    const profile = customerInput({ name: 'Private Customer' })
    const { id, revision } = await store.customers.save(profile, owner, privacyNotice.notice)
    const cash = await reviewed(store, { ...order('coffee'), customer: { id, revision }, linkConsent: privacyNotice.notice }, cashier.username)
    const sale = await store.checkout(cash, cashier.username)
    expect(JSON.stringify(sale)).not.toMatch(/Private Customer|9876543210|reviewer|authority|journal/)
    expect(JSON.stringify(sale)).not.toContain(id)
    await store.settings.write('receipt', { showContact: false, footer: 'Replacement footer' })
    const proposal = await propose()
    await payReviewed(store, order('coffee'), cashier.username)
    expect((await pos.save(proposal, owner)).revision).toBe(2)
    return { cash, sale }
  } finally { await store.close() }
}

async function verify(path: string, { cash, sale }: Awaited<ReturnType<typeof prepare>>, issue: boolean) {
  const store = await openStore(path, billingClock, true)
  try {
    expect((await store.posBilling.read(owner)).active?.revision).toBe(2)
    expect(await store.checkout(cash, cashier.username)).toEqual(sale)
    expect(sale.receiptInfo?.footer).toBe('Approved footer')
    const register = await store.billing.read(owner)
    expect(register.rows).toHaveLength(3)
    const original = await store.billing.document(register.rows[1].id, owner)
    expect(original.info).toEqual(sale.receiptInfo)
    expect(original.counter).toMatchObject({ policyRevision: 1 })
    expect(original.order.buyer).toBeUndefined()
    if (!issue) return
    const next = await payReviewed(store, order('coffee'), cashier.username)
    expect(next.receiptInfo?.footer).toBe('Replacement footer')
    expect(next.fiscal).toMatchObject({ number: 'TI/2026/000003', policyRevision: 2 })
  } finally { await store.close() }
}

test('POS-02/05/06 · lost cash response, intervening sale, replacement, restart and independent restore', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pos-approval-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const source = join(dir, 'practice')
  const restored = join(dir, 'restore')
  const before = await prepare(source)
  await cp(source, restored, { recursive: true })
  await verify(source, before, true)
  await verify(restored, before, false)
}, 90_000)

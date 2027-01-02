import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { billingClock, setupBilling, walkIn } from '../../../tests/billingFixture'
import { reviewed } from '../../../tests/cleared-sale'
import { identify, openDiscounts } from '../../../tests/member-discount-fixture'
import { owner, session } from '../../../tests/member-fixture'
import { cashier, order, practice } from '../../../tests/posSetup'
import { approvalForSale, reviewedReturn } from '../../../tests/saleReturnFixture'
import { asOperator, withSessionCheck } from '../../operator'

test('OB-03G G3 · a member bill stays outside the return workflow, including manual conversion', async () => {
  const store = await openDiscounts(undefined, billingClock)
  onTestFinished(() => store.close())
  await store.directory.setup({ username: owner.username, password: randomUUID(), operationId: randomUUID() })
  const { cafe, save, read } = await setupBilling(store)
  const basket = { ...order('coffee'), menuRevision: 0 }
  const selected = await identify(store, basket)
  const { quoteRef, total } = await store.reviewMemberDiscount(selected, owner, session)
  const member = { reviewRef: selected.reviewRef, quoteRef }
  const sale = await store.checkout({ ...await reviewed(store, basket, owner.username), member }, owner.username, session)
  const base = walkIn(cafe.id)
  const lines = [{ ...base.lines[0], discount: 12000 - total.payable }]
  await save({ kind: 'issue', order: { ...base, lines, receipt: sale.number, channel: 'takeaway' } })
  const rows = (await read()).rows
  await expect(store.saleReturns.review(approvalForSale(sale.number), owner)).rejects.toThrow(/member/i)
  expect(await store.saleReturns.pending(owner)).toEqual([])
  expect((await read()).rows).toEqual(rows)
  expect((await store.today()).sales[0].membership).toEqual(sale.membership)
}, 60_000)

test('OB-03G G3 · refuse a borrowed identity, expired session and competing credit approvals', async () => {
  const { store, pay, approve } = await practice()
  await approve()
  const { number } = await pay()
  const desk = store.saleReturns
  const input = await reviewedReturn(desk, approvalForSale(number))
  const confirm = () => desk.confirm(input, owner)
  let borrowed!: ReturnType<typeof confirm>
  asOperator(cashier.username, () => { borrowed = confirm() })
  await expect(borrowed).rejects.toMatchObject({ statusCode: 403 })
  let expired!: ReturnType<typeof confirm>
  let checks = 0
  withSessionCheck(() => ++checks === 1, () => { expired = confirm() })
  await expect(expired).rejects.toMatchObject({ statusCode: 403 })
  expect((await desk.lookup(number, owner)).credits).toEqual([])
  const outcomes = await Promise.allSettled([confirm(), desk.confirm({ ...input, id: randomUUID() }, owner)])
  expect(outcomes.filter(row => row.status === 'fulfilled')).toHaveLength(1)
  expect(outcomes.find(row => row.status === 'rejected')).toMatchObject({ reason: { statusCode: 409 } })
  expect((await desk.lookup(number, owner)).credits).toHaveLength(1)
}, 60_000)

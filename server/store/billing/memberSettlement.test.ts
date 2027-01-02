import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import type { BillOrder } from '../../../shared/billing'
import { productSales } from '../../../shared/productSales'
import { approve, fixture, now, retail, wholesale } from '../../../tests/billing-domain'
import { billingActions, billingClock, walkIn } from '../../../tests/billingFixture'
import { reviewed } from '../../../tests/cleared-sale'
import { identify, openDiscounts } from '../../../tests/member-discount-fixture'
import { owner, session } from '../../../tests/member-fixture'
import { order, practice } from '../../../tests/posSetup'
import { price } from '../../../tests/total-fixture'

const actor = owner.username
const tender = { cash: 5000, upi: 6000, card: 4300 }
const tax = { cgst: 365, sgst: 363, igst: 0, utgst: 0, cess: 0 }
const totals = { base: 14572, tax, payable: 15300 }
const lines = [{ price: 12000, discount: 2100 }, { price: 6000, discount: 600 }]
type Store = Awaited<ReturnType<typeof openDiscounts>>

test('OB-03D D3 · an indivisible discount is subtracted once per line across all three units', () => {
  const ctx = fixture()
  const line = { productId: 'coffee', name: 'Coffee', quantity: 3, price: 1002, discount: 526 }
  const sale = {
    createdAt: now, number: 1, operationId: randomUUID(), service: 'Dine in' as const, lines: [line], total: 2480,
  }
  ctx.receipt = sale
  const order = { ...retail, receipt: 1, lines: [{ ...retail.lines[0], quantity: 3, discount: 526 }] }
  const bill = approve(ctx, { kind: 'issue', order }).document
  expect(bill?.totals).toMatchObject({ base: 2362, payable: 2480 })
  const summary = productSales({ day: ctx.today, count: 1, total: sale.total, sales: [sale] })
  expect(summary.products).toMatchObject([{ quantity: 3, orders: 1, total: 2480 }])
})

async function counter(automatic: boolean) {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-paid-member-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const sample = await practice(dir)
  try {
    if (automatic) await sample.approve()
  } finally { await sample.store.close() }
  const open = () => openDiscounts(undefined, billingClock, undefined, undefined, dir)
  return { open, site: sample.cafe.id }
}

async function enableClearing(store: Store) {
  const { read, save } = billingActions(store)
  const { policy } = await read()
  const mapping = { ...policy!.mapping, upi: 'AR.UPI', card: 'AR.CARD' }
  await save({ kind: 'setup', policy: { mapping, terms: policy!.terms } })
}

async function payment(store: Store) {
  const basket = { ...order('coffee', 'bread'), menuRevision: 0 }
  await store.stock.reserve({ orderId: basket.operationId, command: randomUUID(), items: basket.items }, actor)
  const check = await identify(store, basket)
  const { quoteRef, total } = await store.reviewMemberDiscount(check, owner, session)
  const member = { reviewRef: check.reviewRef, quoteRef }
  expect(total.payable).toBe(15300)
  return { input: { ...await reviewed(store, basket, actor), member, tender }, total }
}

async function reconcile(store: Store, number: number) {
  const report = await store.today()
  expect(report).toMatchObject({ count: 1, total: 15300, sales: [{ number, lines, tender }] })
  expect(productSales(report).products).toMatchObject([
    { productId: 'coffee', total: 9900 }, { productId: 'bread', total: 5400 },
  ])
  const { rows, unbilled } = await store.billing.read(owner)
  expect(unbilled).toEqual([])
  const issued = rows.filter(row => row.receipt === number)
  expect(issued).toHaveLength(1)
  const bill = await store.billing.document(issued[0].id, owner)
  expect(bill).toMatchObject({ totals, tender, order: { lines: [{ discount: 2100 }, { discount: 600 }] } })
  const journal = (await store.books.books()).entries.find(entry => entry.revision === issued[0].journal)
  expect(journal?.change).toMatchObject({ lines: [
    { code: 'AR.CASH', side: 'debit', paise: 5000 },
    { code: 'AR.UPI', side: 'debit', paise: 6000 },
    { code: 'AR.CARD', side: 'debit', paise: 4300 },
    { code: 'AR.SALES', side: 'credit', paise: totals.base },
    { code: 'OUT.CGST', side: 'credit', paise: tax.cgst },
    { code: 'OUT.SGST', side: 'credit', paise: tax.sgst },
  ] })
  expect((await store.closing.view(false)).preview).toMatchObject({ cash: 5000, tenders: tender })
  expect((await store.inventory.read()).balances.find(row => row.name === 'Coffee beans')?.used).toBe(18)
  expect((await store.stock.read()).bread.outlet).toBe(11)
}

async function automaticPayment(store: Store) {
  try {
    const { input, total } = await payment(store)
    expect(total.gst).toMatchObject({ base: totals.base, tax })
    const check = () => store.posBilling.check(input, actor, session)
    await expect(check()).rejects.toThrow('UPI clearing account')
    await expect(store.checkout(input, actor, session)).rejects.toThrow('UPI clearing account')
    await enableClearing(store)
    await check()
    expect((await store.today()).count).toBe(0)
    const sale = await store.checkout(input, actor, session)
    expect(sale).toMatchObject({ lines, total: totals.payable, tender,
      membership: { maskedCard: 'NUARK-•••92P', original: 18000, saving: 2700, lifetime: 1800, extra: 900 },
      fiscal: { number: 'TI/2026/000001', base: totals.base, tax },
    })
    return { input, sale }
  } finally { await store.close() }
}

test('OB-03D D3/D4 · preflight, rollback, automatic GST, split, closing and retry after restart agree', async () => {
  const { open } = await counter(true)
  const { input, sale } = await automaticPayment(await open())
  const next = await open()
  onTestFinished(next.close)
  expect(await next.checkout(input, actor, session)).toEqual(sale)
  await reconcile(next, sale.number)
}, 90_000)

test('OB-03D D4 · a changed fiscal approval invalidates payment even if the menu total is unchanged', async () => {
  const { open } = await counter(true)
  const store = await open()
  onTestFinished(store.close)
  await enableClearing(store)
  const { input } = await payment(store)
  const { posBilling } = store
  await posBilling.check(input, actor, session)
  const { companyId, revision } = await posBilling.read(owner)
  const draft = { id: randomUUID(), companyId, revision, config: null }
  const { proof } = await posBilling.preview(draft, owner)
  await posBilling.save({ ...draft, proof }, owner)
  await expect(posBilling.check(input, actor, session)).rejects.toMatchObject({ statusCode: 409 })
  await expect(store.checkout(input, actor, session)).rejects.toMatchObject({ statusCode: 409 })
  expect((await store.today()).count).toBe(0)
}, 90_000)

test('OB-03D D3 · later conversion preserves the paid allocation even after menu changes', async () => {
  const { open, site } = await counter(false)
  const store = await open()
  onTestFinished(store.close)
  await enableClearing(store)
  const { input } = await payment(store)
  await store.posBilling.check(input, actor, session)
  const sale = await store.checkout(input, actor, session)
  expect(sale.fiscal).toBeUndefined()
  await price(store, 'coffee', 17000)
  const { read, save } = billingActions(store)
  expect((await read(sale.number)).receipt).toEqual(sale)
  const base = walkIn(site)
  const coffee = base.lines[0]
  function issue(shift: number, market: BillOrder['market'] = 'retail') {
    const buyer = market === 'wholesale' ? { buyer: wholesale.buyer, consent: wholesale.consent } : {}
    const order: BillOrder = { ...base, ...buyer, market, channel: 'takeaway', receipt: sale.number, lines: [
      { ...coffee, discount: 2100 + shift },
      { ...coffee, productId: 'bread', discount: 600 - shift, place: 'handover', activity: 'retail', supply: 'goods' },
    ] }
    return save({ kind: 'issue', order })
  }
  await expect(issue(0, 'wholesale')).rejects.toThrow(/retail/)
  await expect(issue(1)).rejects.toThrow(/receipt/)
  expect((await issue(0)).document?.totals).toMatchObject(totals)
  await reconcile(store, sale.number)
}, 90_000)

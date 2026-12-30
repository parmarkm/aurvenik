import { approveRecipe } from '../../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { walkIn } from '../../../tests/billingFixture'
import { cashier, order, practice } from '../../../tests/posSetup'
import { withSessionCheck } from '../../operator'

const denied = { statusCode: 403 }
const blocked = /POS billing needs attention/
const stale = { statusCode: 409 }

test('POS-01/02 · private approval binds preview, actor and version, survives repeat and pause', async () => {
  const { pos, owner, config, propose, approve, store } = await practice()
  const request = await propose()
  const pending = await propose()
  await expect(pos.read(cashier)).rejects.toMatchObject(denied)
  await expect(pos.save(request, cashier)).rejects.toMatchObject(denied)
  await expect(pos.save({ ...request, config: { ...config, fssai: 'bad' } }, owner)).rejects.toMatchObject({ statusCode: 400 })
  await expect(pos.save({ ...request, config: { ...config, fssai: '' } }, owner)).rejects.toMatchObject(stale)
  const save = () => pos.save(request, owner)
  const [first, second] = await Promise.all([save(), save()])
  expect(first).toEqual(second)
  expect(first).toMatchObject({ actor: owner.username, revision: 1, policy: { config } })
  await expect(pos.save(pending, owner)).rejects.toMatchObject(stale)
  const audit = (await store.activity.read({ search: request.id })).events
  expect(audit).toMatchObject([{ action: 'POS billing', actor: owner.username }])
  expect(JSON.stringify(audit)).not.toContain(config.fssai)
  expect((await approve(null)).revision).toBe(2)
  expect(await save()).toEqual(first)
  expect((await pos.read(owner)).active).toBeUndefined()
  expect((await store.today()).count).toBe(0)
}, 60_000)

test('POS-03 · preflight writes nothing, cashier and direct sales use the same fiscal series', async () => {
  const { store, pos, approve, pay, read, save, cafe } = await practice()
  await approve()
  const input = order('coffee')
  await pos.check(input, cashier.username)
  const oversized = order(...Array<string>(31).fill('coffee'))
  await expect(pos.check(oversized, cashier.username)).rejects.toThrow('30 distinct items')
  expect((await read()).revision).toBe(1)
  const [sale, retry] = await Promise.all([pay(input), pay(input)])
  expect(retry).toEqual(sale)
  expect(sale.fiscal).toMatchObject({ number: 'TI/2026/000001', base: 11429, tax: { cgst: 286, sgst: 285 } })
  expect((await store.inventory.read()).balances.find(r => r.name === 'Coffee beans')?.used).toBe(18)
  const { rows, unbilled } = await read()
  expect(rows[1]).toMatchObject({ actor: cashier.username, receipt: sale.number, amount: 12000 })
  expect(unbilled).toEqual([])
  const journal = (await store.books.books()).entries.find(e => e.revision === rows[1].journal)
  expect(journal?.actor).toBe(cashier.username)
  await expect(read(sale.number)).rejects.toMatchObject(stale)
  expect((await save({ kind: 'issue', order: walkIn(cafe.id) })).document?.number).toBe('TI/2026/000002')
  await store.recipes.save({
    productId: 'latte', revision: 0, menuRevision: 0, operationId: randomUUID(),
    change: { action: 'create', ingredients: [{ name: 'Milk', grams: 160 }], yieldUnits: 1 },
  })
  await approveRecipe(store, 'latte')
  expect((await pay(order('latte'))).fiscal?.number).toBe('BS/2026/000001')
  expect((await pay(order('bread'))).fiscal?.number).toBe('TI/2026/000003')
  expect((await store.stock.read()).bread.outlet).toBe(11)
}, 60_000)

test('POS-04 · a replaced rate blocks linked products only, a new approval is effective prospectively', async () => {
  const { approve, pay, store, pos, config, owner, advance } = await practice()
  await approve()
  const coffee = (await pos.read(owner)).rules.find(r => r.rule.item === 'Cappuccino')!
  const { revision } = await store.tax.read()
  await store.tax.saveRule({
    companyId: coffee.companyId, id: randomUUID(), revision,
    rule: { ...coffee.rule, replaces: coffee.id, from: '2026-12-22', gstBps: 1200 },
  }, owner.username)
  expect((await pos.read(owner)).rules.find(r => r.id === coffee.id)?.rule.through).toBe('2026-12-21')
  await pos.check(order('coffee'), cashier.username)
  advance(1)
  await expect(pos.check(order('coffee'), cashier.username)).rejects.toThrow(blocked)
  await expect(pay()).rejects.toThrow(blocked)
  expect((await pay(order('bread'))).fiscal?.number).toBe('TI/2026/000001')
  const ruleId = (await pos.read(owner)).rules.find(r => r.rule.item === 'Cappuccino')!.id
  const items = config.items.map(i => i.productId === 'coffee' ? { ...i, ruleId } : i)
  await approve({ ...config, items })
  expect((await pay()).fiscal).toMatchObject({ policyRevision: 2, lines: [{ gstBps: 1200 }] })
}, 60_000)

test('POS-04 · locked period, changed session and expired registration cannot post or allow an unbilled sale', async () => {
  const { approve, pay, store, owner, read, start, company, advance } = await practice()
  await approve()
  let checks = 0
  const duringSwitch = new Promise((resolve, reject) => {
    withSessionCheck(() => ++checks === 1, () => { pay().then(resolve, reject) })
  })
  await expect(duringSwitch).rejects.toMatchObject(denied)
  expect((await read()).revision).toBe(1)
  const paid = order('coffee')
  const sale = await pay(paid)
  expect(sale.fiscal?.number).toBe('TI/2026/000001')
  const revision = (await store.books.books()).revision
  await store.books.saveBook({
    companyId: company.id, revision, id: randomUUID(), change: { kind: 'lock', start, reason: 'Reviewed' },
  }, owner.username)
  await expect(pay()).rejects.toThrow(blocked)
  advance(400)
  await expect(pay()).rejects.toThrow(blocked)
  expect(await pay(paid)).toEqual(sale)
  expect((await read()).revision).toBe(2)
  expect((await store.inventory.read()).balances.find(r => r.name === 'Coffee beans')?.used).toBe(18)
}, 60_000)

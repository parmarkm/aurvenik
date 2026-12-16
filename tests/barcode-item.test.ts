import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, onTestFinished, test, vi } from 'vitest'
import { proposeProduct } from '../server/assistant/product'
import { openStore } from '../server/store'
import { catalog } from '../shared/catalog'
import { menuProductSchema, type MenuEdit } from '../shared/products'

const config = { baseUrl: 'http://127.0.0.1:4000', catalog: 'info', model: 'default' } as const
const coffee = { ...catalog[0], active: true }
const bread = { ...catalog[1], active: true }
const barcode = '00123456'
const coded = { ...coffee, barcode }
const assign = { operation: 'assign-barcode', name: coffee.name, barcode }
const remove = { operation: 'remove-barcode', name: coffee.name }
const prompt = 'Assign barcode 00123456 to Cappuccino'
const conflict = { statusCode: 409 }

function edit(product: MenuEdit['product'], revision: number): MenuEdit {
  return { operationId: randomUUID(), product, revision }
}

async function withMenu<T>(dir: string, work: (menu: Awaited<ReturnType<typeof openStore>>['menu']) => Promise<T>) {
  const store = await openStore(dir)
  try {
    return await work(store.menu)
  } finally {
    await store.close()
  }
}

test.each(['000000', '00123456', '999999999999999999'])('preserves every digit of %s', code => {
  expect(menuProductSchema.parse({ ...coffee, barcode: code }).barcode).toBe(code)
})

test.each(['', '12345', '1234567890123456789', '123 456', ' 123456', '123456\n', '１２３４５６', '1e12345', 123456, null])(
  'rejects invalid barcode %j', code => {
    expect(menuProductSchema.safeParse({ ...coffee, barcode: code }).success).toBe(false)
  },
)

test('assignment survives restart, later replacement and removal without changing past replies', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-barcodes-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const request = edit(coded, 0)
  const first = await withMenu(dir, menu => menu.save(request))
  expect(first.revision).toBe(1)
  expect(first.products[0]).toEqual(coded)
  await withMenu(dir, async menu => {
    expect(await menu.read()).toEqual(first)
    expect(await menu.save(edit(coded, 1))).toEqual(first)
    await expect(menu.save({ ...request, product: coffee })).rejects.toMatchObject(conflict)
    const changed = await menu.save(edit({ ...coffee, barcode: '123456' }, 1))
    expect(changed.revision).toBe(2)
    expect(changed.products[0].barcode).toBe('123456')
    const clear = edit({ ...coffee, barcode: undefined }, 2)
    const cleared = await menu.save(clear)
    expect(cleared.revision).toBe(3)
    expect(cleared.products[0].active).toBe(true)
    expect(cleared.products[0]).not.toHaveProperty('barcode')
    expect(await menu.save(clear)).toEqual(cleared)
    expect(await menu.save(edit(clear.product, 3))).toEqual(cleared)
    expect(await menu.save(request)).toEqual(first)
    expect(await menu.read()).toEqual(cleared)
  })
}, 30000)

test('concurrent edits claim a code once, including archived products, until explicitly released', async () => {
  const store = await openStore()
  onTestFinished(store.close)
  const { save, read } = store.menu
  const orders = [edit(coded, 0), edit({ ...bread, barcode }, 0)]
  const outcomes = await Promise.allSettled(orders.map(save))
  expect(outcomes.filter(result => result.status === 'fulfilled')).toHaveLength(1)
  expect(outcomes.find(result => result.status === 'rejected')?.reason).toMatchObject(conflict)
  const winner = (await read()).products.find(item => item.barcode === barcode)!
  const other = winner.id === coffee.id ? bread : coffee
  await expect(save(edit({ ...other, barcode }, 1))).rejects.toMatchObject(conflict)
  await save(edit({ ...winner, active: false }, 1))
  await expect(save(edit({ ...other, barcode }, 2))).rejects.toMatchObject(conflict)
  await save(edit({ ...winner, active: false, barcode: undefined }, 2))
  const released = await save(edit({ ...other, barcode }, 3))
  expect(released.products.filter(item => item.barcode === barcode)).toEqual([{ ...other, barcode }])
})

function reply(intent: unknown) {
  const content = JSON.stringify(intent)
  vi.stubGlobal('fetch', vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ data: [{ model_name: 'default' }] }))
    .mockResolvedValueOnce(Response.json({ choices: [{ message: { content } }] })))
}

afterEach(() => { vi.unstubAllGlobals() })

test('assistant edits only the barcode and preserves the original menu objects', async () => {
  reply(assign)
  const target = await proposeProduct(prompt, [coffee], config)
  expect(target).toEqual(coded)
  expect(coffee.barcode).toBe(catalog[0].barcode)
  reply(remove)
  const active = await proposeProduct('Remove barcode from Cappuccino', [coded], config)
  expect(active).toEqual({ ...coffee, barcode: undefined })
  expect(active).not.toHaveProperty('barcode')
  reply(remove)
  const cleared = await proposeProduct('Remove barcode from Cappuccino', [{ ...coded, active: false }], config)
  expect(cleared).not.toHaveProperty('barcode')
  expect(coded.barcode).toBe(barcode)
})

test.each([
  ['Rename Cappuccino to Flat White', { newName: 'Flat White' }],
  ['Move Cappuccino to Bakery', { category: 'Bakery' }],
  ['Set Cappuccino to ₹135', { price: 135 }],
] as const)('other edits keep the existing code for %s', async (text, changes) => {
  reply({ operation: 'update', name: coffee.name, ...changes })
  expect((await proposeProduct(text, [coded], config)).barcode).toBe(barcode)
})

test.each([
  [prompt, { ...assign, barcode: '123456' }],
  [prompt, { ...assign, barcode: 123456 }],
  [prompt, { ...assign, name: bread.name }],
  [prompt, { ...assign, price: 10 }],
  [prompt, remove],
  ['Assign barcode ００１２３４５６ to Cappuccino', assign],
  ['Assign barcode 00123456 to Cappuccino and archive it', assign],
  ['Remove barcode from Cappuccino and Sourdough Loaf', remove],
  ['Remove barcode from Cappuccino', assign],
  ['Remove barcode from Cappuccino', { ...remove, barcode }],
] as const)('rejects ungrounded or mixed barcode edits %#', async (text, intent) => {
  reply(intent)
  await expect(proposeProduct(text, [coffee, bread], config)).rejects.toMatchObject({ statusCode: 400 })
})

test('the assistant applies the same archived code collision check before preview', async () => {
  reply(assign)
  const products = [coffee, { ...bread, barcode, active: false }]
  await expect(proposeProduct(prompt, products, config)).rejects.toMatchObject(conflict)
})

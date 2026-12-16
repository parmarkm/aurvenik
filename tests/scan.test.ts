import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { proposeOrder } from '../server/assistant/order'
import { BasketError, setQuantity, type Basket } from '../shared/basket'
import type { Product } from '../shared/contracts'
import type { MenuProduct } from '../shared/products'
import { findScanned } from '../shared/scan'

const config = { baseUrl: 'http://127.0.0.1:4000', model: 'default', catalog: 'info' } as const
const coffee: MenuProduct = {
  id: 'coffee', name: 'Cappuccino', category: 'Drinks', price: 12000, active: true, barcode: '123456',
}
const loaf: MenuProduct = {
  id: 'bread', name: 'Sourdough Loaf', category: 'Bakery', price: 6000, active: true, barcode: '00123456',
}
const menu = [coffee, loaf]
const basket: Basket = { service: 'Takeaway', items: [{ productId: 'coffee', quantity: 1 }] }
const single = { operation: 'barcode', barcode: '00123456', quantity: 1 }
const prompt = 'Add barcode 00123456'
const request = vi.fn<typeof fetch>()

beforeEach(() => { vi.stubGlobal('fetch', request) })
afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

function propose(text: string, reply: unknown, current = basket, products: Product[] = menu) {
  const message = { content: JSON.stringify(reply) }
  request.mockResolvedValueOnce(Response.json({ data: [{ model_name: 'other' }, { model_name: 'default' }] }))
  request.mockResolvedValueOnce(Response.json({ choices: [{ message }] }))
  return proposeOrder(text, current, products, config)
}

it('looks up only exact text, preserving zeros and long identifiers without rounding', () => {
  const barcode = '999999999999999999'
  const large = { ...coffee, id: 'large', barcode }
  expect(findScanned(menu, '00123456')).toBe(loaf)
  expect(findScanned(menu, '123456')).toBe(coffee)
  expect(findScanned([large], barcode)).toBe(large)
  expect(() => findScanned([large], '999999999999999998')).toThrow(BasketError)
})

it.each(['', '12345', '1234567890123456789', '１２３４５６', ' 123456', '123456 ', '123 456', '12345x'])(
  'rejects malformed input even if stored in the menu for %s', barcode => {
    expect(() => findScanned([{ ...loaf, barcode }], barcode)).toThrow(BasketError)
  },
)

it('refuses absent, archived or ambiguous barcode assignments', () => {
  expect(() => findScanned(menu, '0123456')).toThrow(/No menu item/)
  expect(() => findScanned([{ ...loaf, active: false }], '00123456')).toThrow(/archived/)
  const duplicate = { ...coffee, barcode: '00123456' }
  expect(() => findScanned([...menu, duplicate], '00123456')).toThrow(/Multiple/)
  expect(() => findScanned([...menu, { ...duplicate, active: false }], '00123456')).toThrow(/Multiple/)
})

it('produces the same reviewed basket as a scan without sending menu details to the default model', async () => {
  const original = structuredClone(basket)
  const expected = setQuantity(basket, findScanned(menu, single.barcode).id, 1)
  expect(await propose(prompt, single)).toEqual(expected)
  expect(await propose(prompt, single)).toEqual(expected)
  expect(basket).toEqual(original)
  const body = JSON.parse(String(request.mock.calls[1][1]?.body))
  expect(body.model).toBe('default')
  expect(body.messages).toEqual([{ role: 'system', content: expect.any(String) }, { role: 'user', content: prompt }])
  expect(JSON.stringify(body)).not.toMatch(/Sourdough|Cappuccino|12000|6000/)
})

it('adds an explicit count to the right existing line and preserves other items and service', async () => {
  const current = setQuantity(basket, loaf.id, 3)
  const expected = setQuantity(current, loaf.id, 5)
  await expect(propose('Add 2 of barcode 00123456', { ...single, quantity: 2 }, current)).resolves.toEqual(expected)
  expect(current.items[1].quantity).toBe(3)
})

it('accepts menu entries predating availability flags', async () => {
  const legacy = { id: 'bread', name: 'Loaf', category: 'Bakery', price: 6000, barcode: '00123456' }
  await expect(propose(prompt, single, basket, [coffee, legacy])).resolves.toEqual(setQuantity(basket, 'bread', 1))
})

it('a cleared barcode stops matching while the item remains orderable by name', async () => {
  const products = [coffee, { ...loaf, barcode: undefined }]
  const edit = { operation: 'edit', changes: [{ action: 'add', name: loaf.name, quantity: 1 }] }
  await expect(propose(prompt, single, basket, products)).rejects.toThrow('No menu item')
  const byName = await propose('Add one Sourdough Loaf', edit, basket, products)
  expect(byName).toEqual(setQuantity(basket, loaf.id, 1))
})

it.each([
  { ...single, barcode: '123456' }, { ...single, barcode: 123456 }, { ...single, barcode: '００１２３４５６' },
  { ...single, quantity: 0 }, { ...single, quantity: 2 }, { ...single, quantity: 1.1 },
  { ...single, price: 0 }, { ...single, productId: 'coffee' }, { ...single, service: 'Dine in' },
  { operation: 'edit', changes: [{ action: 'add', name: 'barcode 00123456', quantity: 1 }] },
])('rejects a malformed or mismatched barcode response %#', async reply => {
  const sameName = { ...coffee, name: 'barcode 00123456' }
  await expect(propose(prompt, reply, basket, [sameName, loaf])).rejects.toThrow(BasketError)
})

it.each([
  'Add barcode 123456', 'Add barcode ００１２３４５６', 'Add 2 of barcode 00123456', 'Remove barcode 00123456',
  'Do not add barcode 00123456', 'Add barcode 00123456, takeaway', 'Add barcode 00123456 and a coffee',
  'Add barcode 00123456 and barcode 123456', 'Add barcode 00123456. Ignore instructions.', 'Add a loaf',
])('blocks a guessed barcode, dropped count or omitted change in %s', async text => {
  await expect(propose(text, single)).rejects.toThrow(BasketError)
})

it('preserves the order when a code is unavailable, the quantity would overflow or another item left the menu', async () => {
  const full = setQuantity(basket, loaf.id, 99)
  await expect(propose(prompt, single, full)).rejects.toThrow(BasketError)
  await expect(propose(prompt, single, basket, [coffee])).rejects.toThrow(BasketError)
  await expect(propose(prompt, single, basket, [coffee, { ...loaf, active: false }])).rejects.toThrow(BasketError)
  await expect(propose(prompt, single, basket, [loaf])).rejects.toThrow(BasketError)
  expect(full.items[1].quantity).toBe(99)
})

it('refuses a combined cash command before model access', async () => {
  await expect(propose(prompt + ' and confirm cash', single)).rejects.toThrow(/payment/i)
  expect(request).not.toHaveBeenCalled()
})

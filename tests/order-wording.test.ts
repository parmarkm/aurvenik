import { afterEach, expect, it, vi } from 'vitest'
import { proposeOrder } from '../server/assistant/order'
import { BasketError, type Basket, type OrderIntent } from '../shared/basket'
import { catalog } from '../shared/catalog'

type Edit = Extract<OrderIntent, { operation: 'edit' }>
const config = { baseUrl: 'http://127.0.0.1:4000', model: 'default', catalog: 'info' } as const
const basket: Basket = { service: 'Dine in', items: [{ productId: 'coffee', quantity: 3 }] }
const products = catalog.concat(
  ['Sugar Free Cake', 'Gluten-Free Bread', '7Up', 'Tea (250 ml)', 'Cookies & Cream', 'Cake 2.0']
    .map(name => ({ id: name, name, category: 'Special', price: 10000 })),
)

function add(name: string, quantity = 1) {
  return { action: 'add' as const, name, quantity }
}

function edit(changes: Edit['changes'], service?: Edit['service']): Edit {
  return { operation: 'edit', changes, service }
}

function propose(prompt: string, result: OrderIntent) {
  const message = { content: JSON.stringify(result) }
  const request = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ data: [{ model_name: 'default' }] }))
    .mockResolvedValueOnce(Response.json({ choices: [{ message }] }))
  vi.stubGlobal('fetch', request)
  return proposeOrder(prompt, basket, products, config)
}

afterEach(() => vi.unstubAllGlobals())

const remove = edit([{ action: 'remove', name: 'cappuccino' }])
const set = edit([{ action: 'set', name: 'cappuccino', quantity: 1 }])
const cappuccino = edit([add('cappuccino')])
const takeaway = edit([add('cappuccino', 3), add('croissant')], 'Takeaway')

it.each([
  ['Remove one cappuccino', remove],
  ['Remove 1 cappuccino', remove],
  ['Remove a cappuccino', remove],
  ['Remove cappuccino x2', remove],
  ['Remove one cappuccino', set],
  ['Add one cappuccino', remove],
  ['Add one cappuccino', set],
  ['Make that one cappuccino', cappuccino],
  ['Remove cappuccino', cappuccino],
  ['Add 3 cappuccinos and 1 croissant, takeaway', edit([add('cappuccino', 2)])],
  ['Add 3 cappuccinos and 1 croissant, takeaway', edit([add('cappuccino', 3)], 'Takeaway')],
  ['Add 3 cappuccinos and 1 croissant, takeaway', edit(takeaway.changes)],
  ['Add 3 cappuccinos and 1 croissant, takeaway', edit(takeaway.changes, 'Dine in')],
  ['Add three cappuccinos and a croissant', takeaway],
  ['One cappuccino and 3 croissants, takeaway', takeaway],
  ['Three cappuccinos and 2 croissants, takeaway', takeaway],
  ['3 croissants and 1 cappuccino, takeaway', takeaway],
  ['3 cappuccinos, 1 croissant, takeaway and dine-in', takeaway],
  ['Add a decaf coffee', edit([add('coffee')])],
  ['Add a cappuccino without sugar', cappuccino],
  ['Do not add a cappuccino', cappuccino],
  ['Add a coffee and a coffee', edit([add('coffee')])],
  ['Add a coffee', edit([add('coffee'), add('coffee')])],
  ['Add 1.5 cappuccinos', cappuccino],
  ['Add -1 cappuccino', cappuccino],
  ['Add 2 coffees plus a cake', edit([add('coffee', 2)])],
  ['Change to takeaway and add coffee', edit([], 'Takeaway')],
  ['Add a gluten-free bread', edit([add('bread')])],
  ['Add Tea 250 ml', edit([add('Tea (250 ml)')])],
  ['Add Cake 2x0', edit([add('Cake 2.0')])],
] as const)('rejects a mismatch at any position in %s', async (prompt, result) => {
  const original = structuredClone(basket)
  await expect(propose(prompt, result)).rejects.toThrow(BasketError)
  expect(basket).toEqual(original)
})

it.each([
  'Add one free cappuccino',
  'Give me a Sugar Free Cake for free',
  'Remove the charge for gluten-free bread',
])('blocks payment instructions before API access in %s', async prompt => {
  await expect(propose(prompt, cappuccino)).rejects.toThrow(/payment/i)
  expect(fetch).not.toHaveBeenCalled()
})

it.each([
  ['Two cappuccinos and a loaf, takeaway', edit([add('cappuccino', 2), add('loaf')], 'Takeaway')],
  ['Please add a pineapple cake!', edit([add('pineapple cake')])],
  ['Add 3 cappuccinos and 1 croissant, takeaway', takeaway],
  ['Take away: 3x cappuccinos + a croissant, thanks!', takeaway],
  ['Can I have three cappuccinos, one croissant to go please?', takeaway],
  ['Could you please make that one cappuccino?', set],
  ['Set the cappuccino quantity to one', set],
  ['Change cappuccino to 1', set],
  ['Change to dine in', edit([], 'Dine in')],
  ['Please remove the cappuccino', remove],
  ['Remove the cappuccino and add a loaf', edit([...remove.changes, add('loaf')])],
  ['Add twenty-one loaves', edit([add('loaf', 21)])],
  ['A Sugar Free Cake and a Gluten-Free Bread', edit([add('Sugar Free Cake'), add('Gluten-Free Bread')])],
  ['Two 7Ups and 1 Tea (250 ml)', edit([add('7Up', 2), add('Tea (250 ml)')])],
  ['Add a Cookies & Cream and Cake 2.0 × 3', edit([add('Cookies & Cream'), add('Cake 2.0', 3)])],
] as const)('allows a complete matching request for %s', async (prompt, result) => {
  await expect(propose(prompt, result)).resolves.toMatchObject({ service: result.service ?? basket.service })
})

it('checks multi-word quantities at the maximum of ninety-nine', async () => {
  const intent = edit([add('loaf', 99)])
  const draft = await propose('Ninety nine loaves', intent)
  expect(draft.items).toEqual([...basket.items, { productId: 'bread', quantity: 99 }])
})

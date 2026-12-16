import { expect, test } from 'vitest'
import type { MenuProduct } from '../../shared/products'
import { itemStatus, ruleLocked } from './stockRules'

const product: MenuProduct = {
  id: 'loaf', name: 'Loaf', price: 6000, active: true, barcode: '00123456', category: 'Bakery',
}
const empty = { bakery: 0, outlet: 0, batches: [] }
const atBakery = { bakery: 2, outlet: 0, batches: [{ number: 1, bakery: 2, outlet: 0 }] }
const received = { bakery: 0, outlet: 2, batches: [{ number: 1, bakery: 0, outlet: 2 }] }

test.each(['batch', 'purchased', undefined] as const)('%s requires received stock for menu availability', stockMode => {
  const item = { ...product, stockMode }
  for (const stock of [undefined, empty, atBakery]) {
    expect(itemStatus(item, stock)).toEqual({ label: 'No outlet stock', warning: true })
  }
  expect(itemStatus(item, received)).toEqual({ label: '2 at outlet', ready: true })
})

test('only active coded items made to order can show as available without a receipt', () => {
  const item = { ...product, stockMode: 'made-to-order' as const }
  expect(itemStatus(item)).toEqual({ label: 'Active', ready: true })
  expect(itemStatus({ ...item, active: false })).toEqual({ label: 'Archived' })
  expect(itemStatus({ ...item, barcode: undefined })).toEqual({ label: 'Needs barcode', warning: true })
})

test('a batch locks its rule even with no outlet stock', () => {
  const menu = { revision: 0, products: [product] }
  expect(ruleLocked({ ...menu, stock: { loaf: empty } }, 'loaf')).toBe(false)
  expect(ruleLocked({ ...menu, stock: { loaf: atBakery } }, 'loaf')).toBe(true)
  expect(ruleLocked({ ...menu, stock: { loaf: { ...empty, ruleLocked: true } } }, 'loaf')).toBe(true)
})

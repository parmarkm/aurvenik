import { z } from 'zod'
import type { CounterStock } from './stock'
import type { Product } from './contracts'

export const stockModes = ['batch', 'purchased', 'made-to-order'] as const
export type StockMode = typeof stockModes[number]
export type MenuProduct = Product & { active: boolean; barcode?: string; stockMode?: StockMode }
export type MenuData = { revision: number; products: MenuProduct[]; stock?: CounterStock }

export class MenuError extends Error {
  constructor(message: string, readonly statusCode: 400 | 409 | 412) {
    super(message)
  }
}

function label(limit: number) {
  return z.string()
    .regex(/^[^\p{Cc}\p{Zl}\p{Zp}\u200b\u202a-\u202e\u2066-\u2069]+$/u, 'Use a single line of text.')
    .trim().normalize().overwrite(value => value.replace(/\s+/g, ' ')).min(1).max(limit)
}

export function menuKey(value: string) {
  return value.trim().normalize('NFKC').replace(/\s+/g, ' ').toLowerCase()
}

// A barcode is a text identifier. Leading zeros distinguish different items.
export const barcodeSchema = z.string().regex(/^[0-9]{6,18}$/, 'Use 6 to 18 digits for the barcode.')

export function hasBarcode(product: Pick<MenuProduct, 'barcode'>) {
  return barcodeSchema.safeParse(product.barcode).success
}

export function requiresStock(product: Pick<MenuProduct, 'stockMode'>) {
  return product.stockMode !== 'made-to-order'
}

// Local numeric identifiers. They do not claim a GTIN assigned by a supplier.
export function nextBarcode(products: Pick<MenuProduct, 'barcode'>[], revision = 0) {
  const taken = new Set(products.map(product => product.barcode))
  // Each saved revision advances the suggestion even after a replacement.
  let code = 200000000001 + products.length + revision
  while (taken.has(String(code))) code++
  return String(code)
}

// An ID refers to an existing item. Only the store assigns IDs on creation.
export const menuProductSchema = z.strictObject({
  id: z.string().min(1).max(64).optional(),
  name: label(64),
  price: z.int().min(1).max(9_999_999),
  category: label(32).refine(value => menuKey(value) !== 'all items', 'Choose a category other than All items.'),
  active: z.boolean(),
  barcode: barcodeSchema.optional(),
  stockMode: z.enum(stockModes).optional(),
})

export const menuEditSchema = z.strictObject({
  operationId: z.uuid(),
  revision: z.int().min(0),
  product: menuProductSchema,
})

export type MenuEdit = z.infer<typeof menuEditSchema>

export function validateProduct(product: MenuEdit['product'], products: MenuProduct[]) {
  if (product.id && !products.some(item => item.id === product.id)) {
    throw new MenuError('This item does not exist. Refresh the menu.', 400)
  }
  const conflict = products.find(item => item.id !== product.id && menuKey(item.name) === menuKey(product.name))
  if (conflict) {
    const message = conflict.active ? 'An item has this name.' : 'An archived item has this name. Restore it instead.'
    throw new MenuError(message, 409)
  }
  if (product.barcode && products.some(item => item.id !== product.id && item.barcode === product.barcode)) {
    throw new MenuError('Another menu item already uses this barcode. Check archived items too.', 409)
  }
  const existing = products.find(item => menuKey(item.category) === menuKey(product.category))
  if (existing && existing.category !== product.category) {
    throw new MenuError('Use the existing category spelling “' + existing.category + '”.', 400)
  }
}

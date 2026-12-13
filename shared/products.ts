import { z } from 'zod'
import type { Product } from './contracts'

export type MenuProduct = Product & { active: boolean }
export type MenuData = { revision: number; products: MenuProduct[] }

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

// An ID refers to an existing item. Only the store assigns IDs on creation.
export const menuProductSchema = z.strictObject({
  id: z.string().min(1).max(64).optional(),
  name: label(64),
  price: z.int().min(1).max(9_999_999),
  category: label(32).refine(value => menuKey(value) !== 'all items', 'Choose a category other than All items.'),
  active: z.boolean(),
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
  const existing = products.find(item => menuKey(item.category) === menuKey(product.category))
  if (existing && existing.category !== product.category) {
    throw new MenuError('Use the existing category spelling “' + existing.category + '”.', 400)
  }
}

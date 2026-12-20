import type { purchasePrompt } from '../../shared/purchasePrompt'
import { menuKey, type MenuData, type MenuProduct } from '../../shared/products'
import { purchaseSchema, type PurchaseInput } from '../../shared/purchases'

export type PurchaseHint = NonNullable<ReturnType<typeof purchasePrompt>>
export type PurchaseBasis = { menu: MenuData; today: string }
export type PurchaseDraft = {
  productId?: string; barcode: string; lot: string; quantity: string; manufactured: string; expiry: string
}
export type PurchaseReview = { input: PurchaseInput; name: string; barcode?: string }

export function purchasedItems(menu: MenuData) {
  return menu.products.filter(item => item.active && item.stockMode === 'purchased')
}

export function purchaseItem(items: MenuProduct[], { productId, barcode }: PurchaseDraft) {
  if (productId) return items.find(item => item.id === productId && (item.barcode ?? '') === barcode)
  if (barcode) return items.find(item => item.barcode === barcode)
}

export function purchaseDraft(hint: PurchaseHint, menu: MenuData): PurchaseDraft | undefined {
  const { name, quantity } = hint
  const matches = name ? purchasedItems(menu).filter(item => menuKey(item.name) === menuKey(name)) : []
  if (name && matches.length !== 1) return
  const [item] = matches
  return {
    productId: item?.id, barcode: item?.barcode ?? hint.barcode ?? '', quantity: quantity ? String(quantity) : '',
    lot: hint.lot ?? '', manufactured: hint.manufactured ?? '', expiry: hint.expiry ?? '',
  }
}

export function reviewPurchase({ menu, today }: PurchaseBasis, draft: PurchaseDraft, operationId: string): PurchaseReview {
  const { lot, quantity, manufactured, expiry } = draft
  const product = purchaseItem(purchasedItems(menu), draft)
  if (!product) throw new Error('Choose a resale product from the list or scan its barcode.')
  if (!lot.trim()) throw new Error('Enter the supplier lot printed on the pack.')
  if (!/^\d{1,3}$/.test(quantity) || Number(quantity) < 1) throw new Error('Enter a whole quantity from 1 to 999.')
  if (!manufactured || !expiry) throw new Error('Enter both dates printed on the pack.')
  if (manufactured > today) throw new Error('The manufacture date cannot be in the future.')
  if (expiry < today) throw new Error('This lot has expired and cannot enter sellable stock.')
  const result = purchaseSchema.safeParse({
    operationId, productId: product.id, menuRevision: menu.revision, lot, quantity: Number(quantity), manufactured, expiry,
  })
  if (!result.success) throw new Error('Check the supplier lot and both dates.')
  return { name: product.name, barcode: product.barcode, input: result.data }
}

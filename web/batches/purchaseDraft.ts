import type { purchasePrompt } from '../../shared/purchasePrompt'
import { hasBarcode, type MenuData } from '../../shared/products'
import { purchaseSchema, type PurchaseInput } from '../../shared/purchases'

export type PurchaseHint = NonNullable<ReturnType<typeof purchasePrompt>>
export type PurchaseBasis = { menu: MenuData; today: string }
export type PurchaseDraft = { barcode: string; lot: string; quantity: string; manufactured: string; expiry: string }
export type PurchaseReview = { input: PurchaseInput; name: string; barcode: string }

export function purchasedItems(menu: MenuData) {
  return menu.products.filter(item => item.active && item.stockMode === 'purchased' && hasBarcode(item))
}

export function purchaseDraft(hint: PurchaseHint): PurchaseDraft {
  return {
    barcode: hint.barcode ?? '', quantity: hint.quantity ? String(hint.quantity) : '',
    lot: '', manufactured: '', expiry: '',
  }
}

export function reviewPurchase({ menu, today }: PurchaseBasis, draft: PurchaseDraft, operationId: string): PurchaseReview {
  const { barcode, lot, quantity, manufactured, expiry } = draft
  const product = purchasedItems(menu).find(item => item.barcode === barcode)
  if (!product) throw new Error('Scan a purchased item or select it from the list.')
  if (!lot.trim()) throw new Error('Enter the supplier lot printed on the pack.')
  if (!/^\d{1,3}$/.test(quantity) || Number(quantity) < 1) throw new Error('Enter a whole quantity from 1 to 999.')
  if (!manufactured || !expiry) throw new Error('Enter both dates printed on the pack.')
  if (manufactured > today) throw new Error('The manufacture date cannot be in the future.')
  if (expiry < today) throw new Error('This lot has expired and cannot enter sellable stock.')
  const result = purchaseSchema.safeParse({
    operationId, productId: product.id, menuRevision: menu.revision, lot, quantity: Number(quantity), manufactured, expiry,
  })
  if (!result.success) throw new Error('Check the supplier lot and both dates.')
  return { name: product.name, barcode, input: result.data }
}

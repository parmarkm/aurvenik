import { BasketError } from './basket'
import { barcodeSchema, type MenuProduct } from './products'

export function findScanned(products: MenuProduct[], barcode: string): MenuProduct {
  if (!barcodeSchema.safeParse(barcode).success) {
    throw new BasketError('Scan or enter a barcode with 6 to 18 digits.')
  }
  const matches = products.filter(product => product.barcode === barcode)
  if (!matches.length) throw new BasketError('No menu item matches this barcode. Check the code in Menu items.')
  if (matches.length > 1) throw new BasketError('Multiple items use this barcode. Check Menu items.')
  if (!matches[0].active) throw new BasketError('This item is archived. Restore it in Menu items first.')
  return matches[0]
}

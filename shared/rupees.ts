import { menuProductSchema } from './products'

// Append exactly two paise digits before parsing, so ₹1.15 never becomes 114 paise.
export function parsePrice(value: string): number | undefined {
  const parts = /^(\d+|\d{1,2},\d{3})(?:\.(\d{1,2}))?$/.exec(value.trim())
  if (!parts) return undefined
  const digits = parts[1].replace(',', '') + (parts[2] ?? '').padEnd(2, '0')
  return menuProductSchema.shape.price.safeParse(Number(digits)).data
}

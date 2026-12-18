import { z } from 'zod'
import { materialKind, materialKey } from './materials'
import { menuProductSchema } from './products'
import { ingredientInputSchema } from './recipes'

export const materialCodeSchema = z.string().trim().toUpperCase()
  .regex(/^[A-Z0-9][A-Z0-9._/-]{0,31}$/, 'Use up to 32 letters, digits, dots, underscores, slashes or hyphens.')

// Check only the barcode structure. Assignment and ownership remain supplier information.
function hasCheckDigit(value: string) {
  if (/^0+$/.test(value)) return false
  const digits = [...value].reverse()
  return digits.reduce((sum, digit, index) => sum + Number(digit) * (index % 2 ? 3 : 1), 0) % 10 === 0
}

const gtinLength = /^(?:\d{8}|\d{12,14})$/
export const gtinSchema = z.string().trim().regex(gtinLength, 'Enter a GTIN with 8, 12, 13 or 14 digits.')
  .refine(hasCheckDigit, 'Check the supplier GTIN and its check digit.')

export const materialPlanningSchema = z.object({
  leadDays: z.int().min(0).max(90).optional(),
  shelfLifeDays: z.int().min(1).max(3650).optional(),
  coverDays: z.int().min(1).max(90).optional(),
  safetyDays: z.int().min(0).max(30).optional(),
})
export const planningKeys = materialPlanningSchema.keyof().options

export const newMaterialSchema = z.strictObject({
  operationId: z.uuid(),
  kind: materialKind,
  name: ingredientInputSchema.shape.name,
  category: menuProductSchema.shape.category,
  code: materialCodeSchema.optional(),
  hsn: z.string().trim().regex(/^\d{4}(?:\d{2}){0,2}$/, 'Enter a 4, 6 or 8 digit HSN code.').optional(),
  gtin: gtinSchema.optional(),
  reorderLevel: z.int().min(0).max(100_000_000).optional(),
  ...materialPlanningSchema.shape,
})

export type NewMaterial = z.infer<typeof newMaterialSchema>
export type MaterialItem = Omit<NewMaterial, 'operationId' | 'code'> & {
  code: string
  version?: number
  ins?: string
  ifct?: string
  source: 'starter' | 'custom' | 'existing'
}

// A scanner may return the supplier's GTIN padded to 14 digits.
export function materialAlias(value: string) {
  const key = materialKey(value)
  return gtinLength.test(key) ? key.padStart(14, '0') : key
}

export function looksLikeMaterialCode(value: string) {
  return /^(?:(?:ING|PKG|MAT)-\d+|LEG-[A-F\d]{12}|\d{8}|\d{12,14})$/i.test(materialKey(value))
}

function uniqueMatch(items: readonly MaterialItem[], value: string, kind?: MaterialItem['kind']) {
  const key = materialAlias(value)
  let found: MaterialItem | undefined
  for (const item of items) {
    if (kind && item.kind !== kind) continue
    const matches = materialAlias(item.code) === key || (item.gtin && materialAlias(item.gtin) === key)
    if (!matches && (!kind || materialKey(item.name) !== materialKey(value))) continue
    if (found) return undefined
    found = item
  }
  return found
}

export function materialByCode(items: readonly MaterialItem[], code: string) {
  return uniqueMatch(items, code)
}

export function findMaterial(items: readonly MaterialItem[], kind: MaterialItem['kind'], nameOrCode: string) {
  return uniqueMatch(items, nameOrCode, kind)
}

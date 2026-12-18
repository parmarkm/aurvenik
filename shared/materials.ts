import { z } from 'zod'
import { ingredientInputSchema, ingredientKey } from './recipes'
import { scaledGrams } from './recipeYield'

export const materialKind = z.enum(['ingredient', 'packaging'])
export const materialAmount = z.int().min(1).max(100_000_000)
const materialName = ingredientInputSchema.shape.name

export const materialReceiptSchema = z.strictObject({
  operationId: z.uuid(),
  kind: materialKind,
  name: materialName,
  quantity: materialAmount,
})
export type MaterialReceiptInput = z.infer<typeof materialReceiptSchema>
export type MaterialReceipt = MaterialReceiptInput & { receivedAt: string; receivedBy: string; billId?: string }
export type MaterialTotal = Pick<MaterialReceiptInput, 'kind' | 'name' | 'quantity'> & { key: string }

export class MaterialError extends Error {
  constructor(message: string, readonly statusCode: 400 | 409) {
    super(message)
  }
}

export function materialKey(name: string) {
  return ingredientKey(name)
}

export function materialReceiptPrompt(prompt: string) {
  const match = /^receive (\d+(?:\.\d{1,3})?) (kg|g|units?) of (.+)$/iu.exec(prompt.trim())
  if (!match) return undefined
  const unit = match[2].toLowerCase()
  if (unit !== 'kg' && match[1].includes('.')) return undefined
  const [whole, fraction = ''] = match[1].split('.')
  const amount = unit === 'kg' ? Number(whole + fraction.padEnd(3, '0')) : Number(whole)
  const input = materialReceiptSchema.omit({ operationId: true }).safeParse({
    quantity: amount, kind: unit.startsWith('unit') ? 'packaging' : 'ingredient', name: match[3],
  })
  return input.success ? input.data : undefined
}

export function ingredientRequirements(
  lines: { name: string; grams: number }[], yieldUnits: number, planned: number, totals: MaterialTotal[],
) {
  const received = new Map(totals.filter(row => row.kind === 'ingredient').map(row => [row.key, row.quantity]))
  return lines.map(({ name, grams }) => {
    const required = scaledGrams(grams, planned, yieldUnits)
    const recorded = received.get(materialKey(name))
    return { name, required, recorded, gap: recorded === undefined ? undefined : Math.max(0, required - recorded) }
  })
}

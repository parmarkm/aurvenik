import { z } from 'zod'
import { packagingNeeds, type InventoryPrompt, type MaterialRecipe, type MaterialNeed } from '../modules/inventory/index'
import { materialReceiptSchema } from './materials'
import { scaledGrams } from './recipeYield'

export {
  type MaterialKind, type MaterialNeed, type InventoryBalance, type MaterialPick,
  type MaterialLot, type InventoryMovement, type InventoryReport, type InventoryReview,
  type InventoryView, type InventoryPrompt, type MaterialRecipe, packagingNeeds,
} from '../modules/inventory/index'

const identifier = { operationId: z.uuid(), revision: z.string().min(1).max(128) }
const report = materialReceiptSchema.omit({ operationId: true }).extend({
  action: z.enum(['count', 'dispose']),
  receiptId: z.uuid().optional(),
  quantity: z.int().min(0).max(100_000_000),
  reason: z.string().trim().min(1).max(200),
}).refine(input => input.action === 'count' ? !input.receiptId : input.quantity > 0)

export const inventorySchema = z.discriminatedUnion('action', [
  report.safeExtend(identifier),
  z.strictObject({ ...identifier, action: z.enum(['approve', 'reject']), reportId: z.uuid() }),
])
export type InventoryInput = z.infer<typeof inventorySchema>

export function inventoryPrompt(text: string): InventoryPrompt | undefined {
  const request = text.trim()
  if (/^(?:show|view|open) (?:material stock|materials inventory|inventory(?: management)?|material history)$/i.test(request)) return { action: 'show' }
  const decision = /^(approve|reject) (ingredient|packaging) (.+)$/iu.exec(request)
  if (decision) {
    const name = materialReceiptSchema.shape.name.safeParse(decision[3])
    if (name.success) return {
      action: decision[1].toLowerCase() === 'approve' ? 'approve' : 'reject',
      kind: decision[2].toLowerCase() === 'ingredient' ? 'ingredient' : 'packaging', name: name.data,
    }
  }
  const match = /^(count|dispose) (\d+) (g|units?) of (.+?) because (.+)$/iu.exec(request)
  if (!match) return
  const input = report.safeParse({
    action: match[1].toLowerCase(), quantity: Number(match[2]), kind: match[3].toLowerCase() === 'g' ? 'ingredient' : 'packaging',
    name: match[4], reason: match[5],
  })
  return input.success ? input.data : undefined
}

export function materialNeeds(recipe: MaterialRecipe, quantity: number): MaterialNeed[] {
  const yieldUnits = recipe.yieldUnits
  const ingredients = yieldUnits ? recipe.ingredients.map(({ name, grams }) => ({
    kind: 'ingredient' as const, name, quantity: scaledGrams(grams, quantity, yieldUnits),
  })) : []
  return [...ingredients, ...packagingNeeds(recipe, quantity)]
}

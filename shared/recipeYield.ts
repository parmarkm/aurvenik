import { z } from 'zod'
import { menuKey } from './products'

export const yieldUnitsSchema = z.int().min(1).max(999)

export function requestedRecipeYield(prompt: string) {
  const match = /^set recipe yield for (.+) to (\d{1,3}) units?[.!]?$/iu.exec(menuKey(prompt))
  if (!match) return undefined
  const units = yieldUnitsSchema.safeParse(Number(match[2]))
  return units.success ? { product: match[1], units: units.data } : undefined
}

export function scaledGrams(grams: number, quantity: number, yieldUnits: number) {
  return Math.ceil(grams * quantity / yieldUnits)
}

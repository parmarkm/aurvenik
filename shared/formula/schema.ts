import { z } from 'zod'
import { materialCodeSchema } from '../materialCatalog'

const text = (max = 4000) => z.string().trim().normalize().max(max).default('')
const note = text()
const label = text(180)
const id = z.string().trim().min(1).max(180)
const quantity = z.int().min(0).max(100_000_000_000)
const photos = z.array(id).max(30).default([])
const sku = z.string().trim().toUpperCase().regex(/^(?=.*[A-Z])[A-Z0-9_-]{1,64}$/,
  'Use an internal code with at least one letter and up to 64 letters, digits, hyphens or underscores.')

const pin = z.strictObject({ sku, revision: z.int().positive() })
const ingredientSchema = z.strictObject({
  id, component: label, material: label, code: z.union([z.literal(''), materialCodeSchema]).default(''),
  ref: label, quantity: quantity.positive(), unit: z.enum(['mg', 'ml', 'count', 'mm']).default('mg'),
  recoveryBps: z.int().min(1).max(10000).default(10000), allowanceBps: z.int().min(0).max(10000).default(0),
  pack: quantity.positive().default(1000), reserve: quantity.default(0), extra: quantity.default(0),
  condition: label, grade: label, supplier: label, allergens: label, substitute: label,
  transferFrom: label, destination: label, componentYield: label, stepId: label,
  mgPerUnit: quantity.default(0), conversion: label, source: z.array(pin).max(12).default([]),
  referenceGross: quantity.optional(), referencePrepared: quantity.optional(),
})

const stepSchema = z.strictObject({
  id, component: label, station: note, tools: note, inputs: note, action: note, time: label,
  target: note, endpoint: note, tolerance: note, check: note, correction: note, critical: z.boolean().default(false),
  parallel: z.boolean().default(false), after: z.array(id).max(40).default([]),
  timerSeconds: z.int().min(0).max(604800).default(0), photos,
})

const stageSchema = z.strictObject({
  id, component: label, temperature: z.number().positive().max(600).default(160),
  min: z.number().nonnegative().max(1440).default(0), max: z.number().nonnegative().max(1440).default(0),
  fan: label, steam: label, firstCheck: label, recheck: label, endpoint: note, preheat: label,
})

const programmeSchema = z.strictObject({
  oven: label.default('Off'), preheat: label, setup: note, stages: z.array(stageSchema).max(60).default([]),
  proofer: label.default('Off'), proof: note, proofTemperature: label, humidity: label, proofTime: label, rise: note,
  station: note, calibration: note, tray: label, rails: label, load: note, equipment: note, texture: note,
})

export const shape = z.strictObject({
  sku, name: z.string().trim().normalize().min(1).max(180), productId: label, range: label, diet: label,
  description: note, taste: note, yieldUnits: z.int().min(1).max(999).default(1), unitMg: quantity.default(0),
  servings: z.int().min(0).max(100000).default(0), portion: label, allergens: note, geometry: note,
  design: text(16000), finish: text(16000), packing: note, holding: note, dispatch: note, limits: note,
  acceptance: text(16000), nutrition: note, workingStock: note,
  loads: z.array(id).min(1).max(20).default(['Control', 'Full load']),
  ingredients: z.array(ingredientSchema).max(400).default([]), steps: z.array(stepSchema).max(200).default([]),
  programme: programmeSchema.prefault({}), photos,
})

export type Formula = z.infer<typeof shape>
export type Ingredient = z.infer<typeof ingredientSchema>
export type Step = z.infer<typeof stepSchema>
export type Stage = z.infer<typeof stageSchema>
export type Programme = z.infer<typeof programmeSchema>

export function blankFormula(sku = '', name = ''): Formula {
  return { ...shape.parse({ sku: 'DRAFT', name: 'Draft' }), sku, name }
}

export function blankIngredient(id: string): Ingredient {
  return ingredientSchema.parse({ id, quantity: 1 })
}

export function blankStep(id: string): Step {
  return stepSchema.parse({ id })
}

export function blankStage(id: string): Stage {
  return stageSchema.parse({ id })
}

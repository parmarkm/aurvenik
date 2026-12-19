import type { BatchLabelJob } from './batchLabel'
import { countedPieces, transferFields } from './transfer'
import { pairedShortage, shortageFields, type ProductionSchedule } from './productionSchedule'
import { unavailableShortage, type ShortageTotals } from './shortages'
import { blockedWaste, type WasteRecord } from './waste'
import type { Replenishment, ReplenishmentLink } from './replenishment'
import { z } from 'zod'
import { recipeEditSchema, type Recipe } from './recipes'

export class BatchError extends Error {
  constructor(message: string, readonly statusCode: 400 | 409) {
    super(message)
  }
}

export const batchInputSchema = z.strictObject({
  operationId: z.uuid(),
  productId: recipeEditSchema.shape.productId,
  menuRevision: z.int().min(0),
  recipeRevision: z.int().min(1),
  quantity: z.int().min(1).max(999),
  manufactured: z.iso.date(),
  days: z.int().min(1).max(365),
})

export type BatchInput = z.infer<typeof batchInputSchema>
const unitCountSchema = z.strictObject({
  quantity: z.int().min(1).max(999),
})
export const outputReviewSchema = z.strictObject({
  manufactured: z.iso.date(), expiry: z.iso.date(), revision: z.int().min(0),
}).refine(({ manufactured, expiry }) => expiry >= manufactured && expiry <= expiryDate(manufactured, 365))
export const batchOutputSchema = unitCountSchema.extend({
  ...shortageFields, review: outputReviewSchema.optional(),
}).refine(pairedShortage)
export type BatchOutputInput = z.infer<typeof batchOutputSchema>
export type BatchOutput = Omit<BatchOutputInput, 'review'> & {
  manufactured: string; expiry: string; completedAt?: string; completedBy?: string
}

export const outletReceiptSchema = unitCountSchema.extend({
  operationId: z.uuid(), ...transferFields, expectedRemaining: z.int().min(1).max(999).optional(),
}).refine(countedPieces)
export type OutletReceiptInput = z.infer<typeof outletReceiptSchema>
export type OutletReceipt = OutletReceiptInput & { receivedAt: string; receivedBy?: string; fromDispatch?: true; implicitDispatch?: true }
export type BatchDispatch = OutletReceiptInput & { dispatchedAt: string; dispatchedBy?: string; requests?: ReplenishmentLink[] }

export function receivedUnits(plan: { receipts?: OutletReceipt[] }) {
  return plan.receipts?.reduce((total, receipt) => total + receipt.quantity, 0) ?? 0
}

type MovementHistory = Pick<BatchPlan, 'dispatches' | 'receipts' | 'waste'>

export function dispatchedUnitsAccountedFor(plan: MovementHistory) {
  const accepted = plan.receipts?.reduce((total, entry) => total + (entry.fromDispatch ? entry.quantity : 0), 0) ?? 0
  // A rejected disposal never reverses the physical arrival or return.
  const expired = plan.waste?.reduce((total, entry) => total + (entry.expiredTransfer ? entry.quantity : 0), 0) ?? 0
  return accepted + expired
}

export function batchLocations(plan: MovementHistory & Pick<BatchPlan, 'output'>) {
  const arrived = plan.waste?.filter(entry => entry.expiredTransfer && entry.location === 'outlet') ?? []
  const received = receivedUnits(plan) + arrived.reduce((sum, entry) => sum + entry.quantity, 0)
  const sent = plan.dispatches?.reduce((total, entry) => total + entry.quantity, 0) ?? 0
  const transit = sent - dispatchedUnitsAccountedFor(plan)
  return { bakery: (plan.output?.quantity ?? 0) - received - transit, transit, received }
}

type StockSource = Pick<BatchPlan, 'output' | 'dispatches' | 'receipts' | 'waste' | 'shortages'>

export function locationBalance(plan: StockSource, location: 'bakery' | 'outlet', committed: number) {
  const { bakery, received } = batchLocations(plan)
  const physical = location === 'bakery' ? bakery : received - committed
  return physical - blockedWaste(plan, location) - unavailableShortage(plan.shortages, location)
}

export function availableBakery(plan: StockSource) {
  return Math.max(0, locationBalance(plan, 'bakery', 0))
}

export function availableOutlet(plan: StockSource, committed: number) {
  return Math.max(0, locationBalance(plan, 'outlet', committed))
}

export type BatchPlan = BatchInput & {
  purchase?: { lot: string; receivedBy: string; receivedAt: string; barcode?: string }
  shortages?: ShortageTotals
  number: number
  name: string
  ingredients: Recipe['ingredients']
  yieldUnits?: number
  // Absent on legacy plans, which retain their original consumption rules.
  recipeRuns?: number
  packaging?: Recipe['packaging']
  materialUse?: { quantity: number; at: string; actor: string }
  expiry: string
  waste?: WasteRecord[]
  replenishments?: Replenishment[]
  dispatches?: BatchDispatch[]
  receipts?: OutletReceipt[]
  production?: ProductionSchedule
  labelJob?: BatchLabelJob
  output?: BatchOutput
}
export type BatchBook = { today: string; plans: BatchPlan[] }

// The input is already the outlet's calendar date. UTC keeps arithmetic
// independent of the device's time zone and daylight saving transitions.
export function expiryDate(manufactured: string, days: number): string {
  const date = new Date(manufactured + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().split('T')[0]
}

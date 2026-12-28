import type { ShortageTotals, ShortageReport } from './shortages'
import { z } from 'zod'
import type { TenderTotals } from './tender'

export class ClosingError extends Error {
  constructor(message: string, readonly statusCode: 400 | 403 | 404 | 409) {
    super(message)
  }
}

const units = z.number().int().min(0).max(1_000_000)
export const closingSettingsSchema = z.strictObject({
  cutoff: z.string().regex(/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/),
  secondSigner: z.string().regex(/^[a-z0-9][a-z0-9_.-]{0,47}$/).or(z.literal('')),
})
export type ClosingSettings = z.infer<typeof closingSettingsSchema>
export const defaultClosingSettings: ClosingSettings = { cutoff: '00:00', secondSigner: '' }

export const closingInputSchema = z.strictObject({
  id: z.uuid(),
  replaces: z.uuid().optional(),
  version: z.string().length(64),
  day: z.iso.date(),
  cash: z.number().int().min(0).max(100_000_000),
  counts: z.record(z.string().regex(/^[1-9][0-9]*$/), z.strictObject({ bakery: units, outlet: units })),
})
export type ClosingInput = z.infer<typeof closingInputSchema>
export type PurchasedStock = { lot: string; received: number }
export type ClosingStock = {
  shortages?: ShortageTotals
  purchase?: PurchasedStock
  batch: number; name: string; produced: number; sold: number; bakery: number
  outlet: number; transit: number; waste: number; pendingWaste: number; reserved: number
}
export type CloseRefunds = TenderTotals & { count: number }
export type ClosingPreview = {
  refunds?: CloseRefunds
  advanceCollected?: number
  advanceCount?: number
  tenders?: TenderTotals
  creditOrders?: number
  endCutoff?: string
  day: string; cutoff: string; secondSigner: string; version: string; cash: number; orders: number; stock: ClosingStock[]
}
export type ClosingSale = { number: number; createdAt: string; total: number }
export type ClosingRecord = {
  input: ClosingInput; preview: ClosingPreview; submittedBy: string; submittedAt: string
  lateSales?: ClosingSale[]
  signature?: { by: string; at: string }
}
export type ClosingView = {
  cutoffEffectiveDay?: string
  shortages?: ShortageReport[]
  settings: ClosingSettings; preview: ClosingPreview; record?: ClosingRecord; accounts: string[]
  recount?: ClosingPreview; lateSales?: ClosingSale[]; history?: ClosingRecord[]
}

import { z } from 'zod'
import { billInputSchema, type MaterialBill } from '../materialBills'
import { materialCodeSchema as code, type MaterialItem } from '../materialCatalog'
import type { MaterialKind } from '../inventory'
import type { ProcurementRecord } from '../procurement'
import type { Site } from '../site'

const label = (max: number) => z.string().trim().normalize().min(1).max(max).regex(/^[^\p{Cc}\p{Cf}\p{Cs}]+$/u)
const quantity = z.int().min(0).max(100_000_000_000)
const cash = z.int().min(0).max(1_000_000_000_000)
const reason = label(240)
const supplier = billInputSchema.shape.supplier

const spec = z.strictObject({
  action: z.literal('spec'), code, effective: z.iso.date(), grade: label(100), condition: label(100),
  recoveryBps: z.int().min(1).max(10000), allowanceBps: z.int().min(0).max(10000),
  pack: quantity.positive(), reserve: quantity, packPrice: cash.optional(), substitute: code.optional(),
  allergens: label(240).optional(), hsn: z.string().regex(/^\d{4}(?:\d{2}){0,2}$/).optional(),
  taxBps: z.int().min(0).max(10000).optional(),
}).refine(x => x.code !== x.substitute, 'Choose a different material as a substitute.')

const delivery = z.strictObject({
  action: z.literal('delivery'), code, supplier, reference: label(64), date: z.iso.date(),
  lot: label(64), expiry: z.iso.date().optional(), accepted: quantity, damaged: quantity,
  reason: reason.optional(), orderId: z.uuid().optional(),
}).refine(x => x.accepted + x.damaged > 0 && (!x.damaged || !!x.reason), 'Check quantity and explain damage.')

const line = z.strictObject({
  receiptId: z.uuid(), quantity: quantity.positive(), base: cash.positive(), discount: cash, freight: cash,
  cgst: cash, sgst: cash, igst: cash, cess: cash,
}).refine(x => x.discount <= x.base && x.base - x.discount + x.freight > 0, 'Check the discount and net amount.')
  .refine(x => !x.igst || !(x.cgst || x.sgst), 'Do not mix integrated tax with local components.')

const invoice = z.strictObject({
  action: z.literal('invoice'), supplier, invoiceNumber: billInputSchema.shape.invoiceNumber,
  invoiceDate: z.iso.date(), reason: reason.optional(), gstin: z.string().regex(/^[A-Z0-9]{15}$/).optional(),
  lines: z.array(line).min(1).max(100),
  reviewed: z.array(label(320)).max(200).optional(),
}).refine(x => new Set(x.lines.map(l => l.receiptId)).size === x.lines.length, 'Use each delivery only once.')

const issue = z.strictObject({
  action: z.literal('issue'), runId: z.uuid().optional(), receiptId: z.uuid(), trial: label(80), quantity: quantity.positive(), reason,
})
const reconcile = z.strictObject({
  action: z.literal('reconcile'), issueId: z.uuid(), returned: quantity, discarded: quantity,
  safe: z.boolean(), cancelled: z.boolean(), reason,
}).refine(x => !x.returned || x.safe, 'Verify safe return before adding stock.')

const evidence = z.strictObject({
  name: label(180).refine(name => !/[\\/]/.test(name)), type: z.string().max(64),
  data: z.string().min(1).max(4 * Math.ceil(4 * 1024 * 1024 / 3)),
})
export const supplySchema = z.strictObject({
  operationId: z.uuid(), revision: z.int().nonnegative(), siteId: z.uuid(),
  change: z.discriminatedUnion('action', [spec, delivery, invoice, issue, reconcile]),
  evidence: evidence.optional(),
})

export type SupplySpec = z.infer<typeof spec>
export type SupplyDelivery = z.infer<typeof delivery>
export type SupplyInvoice = z.infer<typeof invoice>
export type TrialIssue = z.infer<typeof issue>
export type TrialClose = z.infer<typeof reconcile>
export type MatchLine = z.infer<typeof line>
export type SupplyInput = z.infer<typeof supplySchema>
export type SupplyChange = SupplyInput['change']
export type SupplyEntry = Omit<SupplyInput, 'evidence'> & {
  actor: string
  at: string
  evidence?: { name: string; type: string; digest: string }
  specId?: string
  priorDeficit?: number
  kind?: MaterialKind
  name?: string
  bill?: MaterialBill
  differences?: string[]
}
export type SupplyLot = {
  receiptId: string; siteId: string; code: string; remaining: number; available: number; expired: boolean; unbilled: number
}
export type SupplyBook = {
  sites: Site[]; entries: SupplyEntry[]; items: MaterialItem[]
  procurement: ProcurementRecord[]; bills: MaterialBill[]; lots: SupplyLot[]
}

import { z } from 'zod'
import type { Sale } from '../contracts'
import type { MenuData } from '../products'
import type { ReceiptInfo } from '../settings'
import type { Site } from '../site'
import type { TaxRule } from '../tax'

const item = z.strictObject({ productId: z.string().min(1).max(64), ruleId: z.uuid() })
const config = z.strictObject({
  siteId: z.uuid(),
  supplierAddress: z.string().trim().min(1).max(180).regex(/^[^\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+$/u),
  fssai: z.string().trim().regex(/^(?:\d{14})?$/),
  items: z.array(item).min(1).max(500).refine(list => new Set(list.map(row => row.productId)).size === list.length),
})

export const posDraftSchema = z.strictObject({
  id: z.uuid(), companyId: z.uuid(), revision: z.int32().nonnegative(), config: config.nullable(),
})
export const posApprovalSchema = posDraftSchema.extend({ proof: z.string().regex(/^[a-f0-9]{64}$/) })
export type PosConfig = z.infer<typeof config>
export type PosDraft = z.infer<typeof posDraftSchema>
export type PosApproval = z.infer<typeof posApprovalSchema>
export type PosPreview = { proof: string; samples: Sale[] }

type Stamp = { companyId: string; revision: number; actor: string; at: string }
export type PosPolicy = Stamp & {
  config: PosConfig
  info: ReceiptInfo
  gstin: string
  registrationId: string
  legalName: string
  proof: string
}
export type PosEntry = Stamp & { id: string; policy: PosPolicy | null }
export type PosView = {
  companyId: string
  revision: number
  today: string
  sites: Site[]
  outletId?: string
  menu: MenuData
  info: ReceiptInfo
  rules: TaxRule[]
  active?: PosPolicy
}

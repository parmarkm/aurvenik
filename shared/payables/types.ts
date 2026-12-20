import type { Books } from '../books'
import type { CreditState } from '../inputCredit'
import type { MaterialBill } from '../materialBills'
import type { MaterialSettlement, SettlementInput } from '../materialSettlement'
import type { journal, missingAccounts, Role } from '../payableJournal'
import type { ProcurementRecord } from '../procurement'
import type { Registration } from '../registration'
import type { Site } from '../site'
import type { SupplyEntry } from '../supply'
import type { TaxRecord } from '../tax'
import type { PayableInput } from './schema'

export type TaxPosition = { billId: string; receiptId: string; credit: CreditState }
export type Accrual = { receiptId: string; quantity: number; amount: number }
export type PayableEffect = {
  summary: string
  journal?: NonNullable<ReturnType<typeof journal>>
  accounts?: ReturnType<typeof missingAccounts>
  settlement?: SettlementInput
  taxes?: TaxPosition[]
  accrued?: Accrual
  cleared?: Accrual[]
  registration?: Registration
  supplier?: string
  invoiceNumber?: string
  fiscalYear?: number
  sourceIds?: string[]
}
export type PayableEntry = PayableInput & { actor: string; at: string; effect: PayableEffect }
export type PayableBook = {
  books: Books; bills: MaterialBill[]; settlements: MaterialSettlement[]; supply: SupplyEntry[]
  sites: Site[]; registrations: Registration[]; suppliers: ProcurementRecord[]; checks: TaxRecord[]
  returnable: Record<string, number>
  revision: number; entries: PayableEntry[]; today: string; token: string
}
export type Movement = Partial<Record<Role, number>>
export type Proposal = Omit<PayableEffect, 'journal'> & { movements: Movement[] }
export type PayableRow = {
  bill: MaterialBill; posted: boolean; dueDate?: string; overdue: boolean
  paid: number; credited: number; due: number; credit: number; cost: number; taxes: TaxPosition[]
}
export type AdvanceRow = { advanceId: string; supplier: string; date: string; reference: string; amount: number; remaining: number }
export type DeliveryRow = {
  receiptId: string; siteId: string; supplier: string; reference: string; code: string; lot: string
  kind: 'ingredient' | 'packaging'; date: string; accepted: number; unbilled: number; unposted: number
  outstanding: number; accrued: boolean
}

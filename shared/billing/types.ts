import type { PickupEvidence, Completion } from './pickup'
import type { BookEntry, Books } from '../books'
import type { Sale } from '../contracts'
import type { MenuData } from '../products'
import type { ReceiptInfo } from '../settings'
import type { Site } from '../site'
import type { BatchAllocation } from '../stock'
import type { TaxBook, TaxDocument, TaxResult, Totals } from '../tax'
import type { BillChange, BillDraft, BillOrder, Policy, Terms } from './schema'

export type BillDocument = {
  advance?: number
  tender?: Sale['tender']
  counter?: { supplierAddress: string; fssai: string; policyRevision: number }
  number: string
  date: string
  kind: 'invoice' | 'supply' | 'credit' | 'debit'
  legalName: string
  tradingName: string
  order: BillOrder
  terms: Terms
  due: string
  facts: TaxDocument
  result: TaxResult
  totals: Totals
  info: ReceiptInfo
  original?: string
  originalDate?: string
  reason?: string
  sourceLine?: number
}

export type BillEntry = BillDraft & {
  pickup?: PickupEvidence
  actor: string
  at: string
  document?: BillDocument
  receipt?: number
  batches?: BatchAllocation[]
  journal?: number
  terms?: Terms
}

export type BillRow = {
  id: string
  revision: number
  kind: BillChange['kind']
  at: string
  actor: string
  number?: string
  original?: string
  due?: string
  readyAt?: string
  amount?: number
  outstanding?: number
  refund?: number
  receipt?: number
  journal?: number
  open?: boolean
  market?: BillOrder['market']
  channel?: BillOrder['channel']
  settlement?: BillOrder['settlement']
}

export type BillingView = {
  unbilled: Pick<Sale, 'number' | 'createdAt' | 'total'>[]
  companyId: string
  revision: number
  today: string
  sites: Site[]
  menu: MenuData
  policy?: Policy
  rows: BillRow[]
  receipt?: Sale
  outletId?: string
}

type PreviousSerial = { number: string; date: string }
export type CounterSeries = { revision: number; gstin: string; invoice?: PreviousSerial; supply?: PreviousSerial }

export type BillingContext = {
  pickup?: PickupEvidence
  completion?: Completion
  preorderAdvance?: number
  counterSeries?: CounterSeries
  books: Books
  tax: TaxBook
  entries: BillEntry[]
  menu: MenuData
  info: ReceiptInfo
  today: string
  now: string
  receipt?: Sale
  outletId?: string
}

export type BillingPreview = {
  advance?: number
  batches?: BatchAllocation[]
  proof: string
  document?: BillDocument
  journal?: BookEntry['change']
  accounts?: Extract<BookEntry['change'], { kind: 'account' }>[]
  terms?: Terms
  order?: BillOrder
}

export type Proposal = Omit<BillingPreview, 'proof'>

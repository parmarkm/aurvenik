import type { Company } from '../company'
import type { Registration } from '../registration'
import type { Site } from '../site'
import type { Activity } from '../siteOptions'
import type { TradingBrand } from '../tradingBrand'
import type { Amounts, Levy, TaxComponents, Totals } from '../../modules/tax/index'

export type Flow = 'sale' | 'purchase' | 'transfer'
export type Supply = 'goods' | 'restaurant'
export type Treatment = 'taxable' | 'exempt' | 'nil' | 'non-gst'

export type RuleDraft = {
  siteId: string
  activity: Activity
  flow: Flow
  item: string
  supply: Supply
  code: string
  treatment: Treatment
  gstBps: number
  cessBps: number
  reverse: boolean
  from: string
  through: string
  authority: string
  source: string
  jurisdiction: string
  conditions: string
  example: string
  reviewer: string
  replaces?: string
}

export type TaxLine = {
  activity?: Activity
  item: string
  supply: Supply
  amount: number
  discount: number
  inclusive: boolean
  place: 'delivery' | 'handover' | 'performance'
  placeState: string
  actual?: TaxComponents
}

export type TaxDocument = {
  flow: Flow
  activity: Activity
  siteId: string
  date: string
  reference: string
  counterparty: string
  supplierState: string
  shipFrom: string
  recipientState: string
  buyer: 'registered' | 'address' | 'no-address'
  destinationId: string
  valuation: string
  roundRupee: boolean
  lines: TaxLine[]
}

type Command = { id: string; companyId: string; revision: number }
export type RuleInput = Command & { rule: RuleDraft }
export type CheckInput = Command & { document: TaxDocument; tradingName: string }
type Stamp = { actor: string; at: string }
export type TaxRule = RuleInput & Stamp

export type AssessedLine = Amounts & {
  rule: TaxRule
  levy: Levy
  placeState: string
  reason: string
}
export type TaxResult = {
  supplierState: string
  site: Site
  registration: Registration
  destination?: Site
  receiving?: Registration
  movement: boolean
  lines: AssessedLine[]
  totals?: Totals
  requirements: string[]
}

export type TaxContext = {
  company: Company | null
  brand: TradingBrand | null
  sites: Site[]
  registrations: Registration[]
}
export type TaxRecord = CheckInput & Stamp & {
  result: TaxResult
  legalName: string
}
export type TaxBook = TaxContext & { revision: number; rules: TaxRule[]; checks: TaxRecord[] }
export type { Amounts, Levy, TaxComponents, Totals, Activity }

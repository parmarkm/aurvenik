import type { InventoryBalance, MaterialNeed } from '../inventory'
import type { MaterialBill } from '../materialBills'
import type { PlanningPeriod } from '../planning/calendar'
import type { Recipe } from '../recipes'
import type { ForecastDay, Learning } from './learning'
import type { Demand, SalesDay } from './demand'

type Supply = {
  bakery: number
  outlet: number
  reserved: number
  inTransit: number
  planned: number
  inProgress: number
  waste: number
}

type Product = Supply & { productId: string; name: string; mode: 'batch' | 'made-to-order' }
type Opening = { capturedAt?: string; openingForecast?: number }
export type ProductInput = Product & Opening & { history?: ForecastDay[]; sales: SalesDay[]; recipe?: Recipe; plannedNeeds?: MaterialNeed[] }
export type AdviceInputs = {
  today: string
  asOf: string
  firstTradingDay?: string
  menuRevision: number
  products: ProductInput[]
  periods: PlanningPeriod[]
  balances: InventoryBalance[]
  pendingNeeds: MaterialNeed[]
  bills: MaterialBill[]
}

export type AdviceLine = MaterialNeed & {
  available: number
  committed: number
  short: number
  cost?: number
  invoiceDate?: string
}

export type AdviceRow = Product & Opening & {
  learning?: Learning
  festival?: boolean
  demand: Demand
  target: number
  gap: number
  quantity: number
  canMake: number
  yieldUnits?: number
  recipeRevision?: number
  lines: AdviceLine[]
  pendingShortages?: MaterialNeed[]
  cost?: number
  draftCost?: number
  findings: Finding[]
}

export type AdviceBook = {
  scenario?: Scenario
  revision: string
  today: string
  asOf: string
  menuRevision: number
  rows: AdviceRow[]
}
export type Scenario = { productId: string; target: number }
export const findings = [
  'pendingShortage', 'shortage', 'mix', 'transfer', 'incoming', 'waste', 'surplus', 'lowHistory', 'rising', 'falling',
  'event', 'recipe', 'covered', 'cafe', 'costUnknown', 'inProgress', 'planned', 'target',
] as const
export type Finding = typeof findings[number]
export type AdviceReview = { priorities: Finding[] }

import type { ClosingStock } from './closing'

/** Ingredient quantities are grams per recipe. Packaging is units per finished item. */
export type TraceRecipe = {
  productId: string
  name: string
  active: boolean
  revision: number
  quantity: number
  yieldUnits?: number
}

/** Usage is a posted inventory movement. A planned quantity never proves consumption. */
export type TraceBatch = Omit<ClosingStock, 'batch' | 'purchase'> & {
  number: number
  recipeRevision: number
  planned: number
  plannedNeed?: number
  used?: number
  started?: number
  stage?: string
  manufactured?: string
  expiry?: string
  expired: boolean
  dispatched: number
  received: number
  availableOutlet: number
  availableBakery: number
}

/** Historical units sold and material used, grouped by the recipe at the time of sale. */
export type TraceSale = {
  productId: string
  name: string
  recipeRevision: number
  sold: number
  used: number
}

export type MaterialTrace = {
  code: string
  asOf: string
  recipes: TraceRecipe[]
  batches: TraceBatch[]
  sales?: TraceSale[]
}

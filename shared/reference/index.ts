// Read-only source data. The package grants no authority or stock identity.
export type ReferenceCounts = {
  variants: number
  preparedLines: number
  fractionalGramLines: number
  variantsWithFractionalGrams: number
  variantsWithSubGramInputs: number
  products: number
  distinctSourceLabels: number
  pages: number
  formFields: number
  formPages: number
  coverImages: number
  designSheets: number
  alternativeBatches: number
  trialVersions: number
  productionRecipes: number
}

export type ReferenceMaterial = { ref: string, name: string }

export type ReferenceVariant = {
  productId: string
  sku: string
  name: string
  sourceName: string
  range: string
  diet: string
  yieldUnits: number
  targetUnitMg: number
  hash: string
  missing: string[]
  components: { component: string, ref: string, preparedMg: number }[]
  totals: { ref: string, preparedMg: number, grossMg: number, recoveryPct: number, starredStock?: boolean }[]
  methodScope: string
  equipment: Record<string, unknown>
  details: Record<string, unknown>
}

type Cell = { target?: string | number | null, field?: string, multiline?: boolean }
export type ReferenceWorksheet = {
  section: string
  title: string
  page: number
  grids: { columns: string[], rows: Cell[][] }[]
}

export type ReferenceGuide = {
  productId: string
  cover: string
  designSheet: string
  first: number
  last: number
  sections: Record<string, unknown>
  worksheets: ReferenceWorksheet[]
}

export type ReferencePage = {
  page: number
  pdfPage: number
  text: string
  titles: string[]
  relatedPages?: number[]
  orientation?: string
}

export type Reference = {
  digest: string
  packageId: string
  scope: 'sample' | 'full'
  master: string
  revision: string
  counts: ReferenceCounts
  materials: ReferenceMaterial[]
  variants: ReferenceVariant[]
  guides: ReferenceGuide[]
  pages: ReferencePage[]
  chapters: { title: string, page: number, level: number }[]
  pdf: string
  metadata: Record<string, unknown>
}

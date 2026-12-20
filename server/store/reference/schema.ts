import { z } from 'zod'
import { check, validate } from './validation'

const label = z.string().min(1).max(500).regex(/\S/)
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/)
const hash = z.string().regex(/^[0-9a-f]{64}$/)
const positive = z.int().positive()
const count = z.int().nonnegative()
const data = z.record(z.string(), z.unknown())
const indices = z.array(count)
const binding = z.record(id, z.array(positive))
const grid = z.object({
  columns: z.array(z.string()).min(1),
  inputs: indices,
  multiline: indices.optional(),
  rows: z.array(z.array(z.union([z.number(), z.string(), z.null()]))),
})
const forms = z.object({
  fieldCount: count, pageCount: count, fieldCountsBySection: z.record(id, count),
  sectionTitles: z.record(id, label), byProduct: z.record(id, binding), reusablePages: data.optional(),
  templates: z.record(id, z.array(grid).min(1)),
  pages: z.record(z.string().regex(/^[1-9]\d*$/), z.object({
    section: id, template: id, fieldCount: positive,
    fieldNames: z.array(label).optional(), fieldPrefix: label.optional(),
  })),
})
const image = z.object({
  sha256: hash, base64: z.string(), mimeType: z.literal('image/jpeg'),
  width: positive, height: positive, sourcePage: positive,
  sourceBoxPt: z.array(z.number().nonnegative()).length(4), role: label,
})
const line = z.strictObject({
  ref: id, material: label, basePrepared_mg: positive,
})
const amounts = z.looseObject({
  baseComponentInputs: z.record(label, z.array(line)),
  baseMaterialTotals: z.array(line.extend({
    baseGross_mg: positive, r04YieldPct: z.number().positive().max(100), starredStock: z.boolean(),
  })).min(1),
  internalTransfers: z.array(z.looseObject({ deductAgain: z.literal(false) })),
})
const ovenStep = z.looseObject({
  temperatureC: z.number().optional(), firstCheckMin: z.number().nonnegative().optional(),
  durationMin: z.union([z.number().positive(), z.array(z.number().positive()).min(1).max(2)]).optional(),
})
const equipment = z.looseObject({
  oven: z.looseObject({
    enabled: z.boolean(),
    programmes: z.array(z.looseObject({ steps: z.array(ovenStep) })).optional(),
  }),
  proofer: z.looseObject({ enabled: z.boolean() }),
  sourcePages: data.optional(),
})
const empty = z.array(z.never()).length(0)
const variant = amounts.extend({
  sourceSku: id, diet: label, controlYieldUnits: positive, targetUnitG: z.number().positive(),
  nutritionServingG: z.number().positive().nullish(),
  methodScope: z.string().optional(), equipment, sourcePages: data,
  trialVersions: empty, productionRecipe: z.null(), productionHistory: empty,
  wholeGramConflictRefs: z.array(id).optional(),
})
const option = amounts.extend({
  trialVersions: empty.optional(), productionRecipe: z.null().optional(), productionHistory: empty.optional(),
})
const product = z.looseObject({
  sourceProductId: id, sourceName: label, proposedName: label.nullish(), range: label,
  r04Pages: z.looseObject({ first: positive, last: positive }),
  images: z.strictObject({ cover: image, designSheet: image }),
  sourcePages: data, appendixPages: data.optional(), formPages: binding,
  chefGuide: z.looseObject({ sourcePageMap: z.record(z.string(), positive).optional() }),
  variants: z.array(variant).min(1), additionalBatchOptions: z.array(option),
  assembly: z.looseObject({
    basis: label, columns: z.array(label).min(1),
    rows: z.array(z.looseObject({ component: label, quantity_mg: z.array(count.nullable()) })),
  }),
  applicableStages: z.array(z.string().regex(/^T0[1-7]$/)),
})
const envelope = z.object({
  format: z.literal('aurvenik.recipes.trials'), schemaVersion: z.literal(1), packageScope: z.enum(['sample', 'full']),
})
const file = envelope.extend({
  packageId: label, siteLabel: label.optional(), brand: label.optional(), readingGuide: z.array(z.string()).optional(),
  source: z.looseObject({
    revision: label, sha256: hash, byteLength: positive, pageCount: positive,
    masterSha256: hash, masterPageCount: positive,
  }),
  counts: z.record(id, count), module: data, forms,
  materials: z.array(z.object({ sourceMaterialRef: id, sourceName: label })).min(1),
  products: z.array(product).min(1),
  reference: z.object({
    contents: z.object({ rows: z.array(z.tuple([count, label, positive])) }),
    pages: z.array(z.object({
      page: positive, pdfPage: positive, text: z.string(), titles: z.array(z.string()),
      relatedPages: z.array(positive), orientation: label,
    })).min(1),
    pdf: z.object({ sha256: hash, mimeType: z.literal('application/pdf'), encoding: z.literal('base64'), base64: z.string() }),
  }),
})

export type FileData = z.infer<typeof file>
export type Product = z.infer<typeof product>
export type Variant = z.infer<typeof variant>
export type Amounts = z.infer<typeof amounts>
export type Forms = z.infer<typeof forms>
export type Picture = z.infer<typeof image>

export function parseFile(value: unknown) {
  const header = envelope.safeParse(value)
  if (!header.success) {
    check(false, '$.' + String(header.error.issues[0].path[0]),
      'Choose an aurvenik.recipes.trials schema 1 sample or full export. Staging files are unsupported.')
  }
  return validate(file, value)
}

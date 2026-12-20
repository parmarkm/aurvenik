import { expect, onTestFinished, test } from 'vitest'
import { openStore } from '../server/store'
import { fromReference } from '../shared/formula'
import type { StudioPreview } from '../shared/studio'
import { referenceFixture } from './referenceFixture'
import { baker, owner, referenceInput, setupStudio, studioClock, studioInput } from './studioFixture'

// Exercise catalogue scale with generated records. Products share a small
// illustrated training chapter. The private full manual is not a fixture.
type Product = ReturnType<typeof referenceFixture>['products'][number]
type Practice = Awaited<ReturnType<typeof setupStudio>>
const ranges = [['F', 'Cakes', 12], ['P', 'Pastries', 12], ['C', 'Cookies', 9], ['L', 'Coffee Partners', 16]] as const
const families = ranges.flatMap(([prefix, range, length]) =>
  Array.from({ length }, (_, i) => ({ id: prefix + String(i + 1).padStart(2, '0'), range })))
const materials = Array.from({ length: 171 }, (_, i) => ({
  sourceMaterialRef: 'M' + (i + 1), sourceName: 'Practice material ' + (i + 1),
}))

function allocations(index: number) {
  const sample = index < 4
  const length = sample ? [22, 22, 21, 21][index] : index < 19 ? 19 : 18
  const fractional = sample ? [5, 3, 4, 1][index] : Number(index < 79)
  return Array.from({ length }, (_, i) => {
    const label = sample ? (index + i) % 23 : (index * 18 + i) % materials.length
    const { sourceMaterialRef: ref, sourceName: material } = materials[label]
    const mg = i < fractional ? index < 2 ? 500 : 1500 : 5000
    return { ref, material, basePrepared_mg: mg }
  })
}

function variant(base: Product, product: number, kind: string, index: number) {
  const rows = allocations(index)
  const sourceSku = 'NA' + families[product].id + kind
  return {
    ...base.variants[0], sourceSku, diet: kind.startsWith('E') ? 'Egg' : 'Eggless',
    targetUnitG: kind.endsWith('1') ? 1000 : 500, baseComponentInputs: { Base: rows },
    wholeGramConflictRefs: rows.filter(r => r.basePrepared_mg % 1000).map(r => r.ref),
    baseMaterialTotals: rows.map(row => ({
      ...row, baseGross_mg: Math.ceil(row.basePrepared_mg / 1000) * 1000, r04YieldPct: 100, starredStock: false,
    })),
  }
}

function product(base: Product, n: number) {
  const { id, range } = families[n]
  const variants = n < 12
    ? ['V5', 'V1', 'E5', 'E1'].map((kind, i) => variant(base, n, kind, n * 4 + i))
    : [variant(base, n, '', 48 + n - 12)]
  const options = []
  if (n >= 12 && n < 45) options.push({ ...variants[0], option: 'scale' })
  if (id === 'C02' || id.startsWith('L')) options.push({ ...variants[0], option: 'portion' })
  return {
    ...base, sourceProductId: id, proposedName: 'Practice ' + id, range,
    formPages: n === 0 ? base.formPages : {}, variants, additionalBatchOptions: options,
  }
}

function packageBytes(full: boolean) {
  const file = referenceFixture(full)
  const size = full ? 49 : 1
  const products = Array.from({ length: size }, (_, i) => product(file.products[0], i))
  const byProduct = Object.fromEntries(products.map(p => [p.sourceProductId, p.formPages]))
  const counts = {
    ...file.counts, products: size, coverImages: size, designSheets: size, variants: full ? 85 : 4,
    distinctSourceLabels: full ? 171 : 23, preparedLines: full ? 1559 : 86, fractionalGramLines: full ? 88 : 13,
    variantsWithFractionalGrams: full ? 79 : 4, variantsWithSubGramInputs: 2, alternativeBatches: full ? 50 : 0,
  }
  return Buffer.from(JSON.stringify({
    ...file, counts, products, materials: materials.slice(0, counts.distinctSourceLabels), forms: { ...file.forms, byProduct },
  }))
}

async function localEdit({ studio, siteId }: Practice) {
  const preview = await studio.preview(packageBytes(false), siteId, owner)
  const { id: referenceId } = await studio.save(referenceInput(siteId, preview), owner)
  const source = await studio.reference(referenceId, baker)
  const formula = fromReference(source, source.variants[0])
  formula.name = 'Local hand edit'
  const draft = await studio.save(studioInput(siteId, 1, {
    action: 'saveDraft', referenceId, formula, expected: 0, reason: 'Test revision',
  }), baker)
  const trial = await studio.save(studioInput(siteId, 2, {
    action: 'startTrial', draftId: draft.id, draftRevision: 1, stage: 'T01', load: 'Control', branch: 'A', change: 'Test',
  }), baker)
  await studio.save(studioInput(siteId, 3, {
    action: 'recordObservation', runId: trial.id, revision: 1,
    observation: { section: 'process', actual: 'Practice reading', result: 'Recorded', stepId: formula.steps[0].id },
  }), baker)
  return { preview, referenceId }
}

function checkMatches(sample: StudioPreview, full: StudioPreview) {
  expect(full.master).toEqual(sample.master)
  expect(full.digest).not.toEqual(sample.digest)
  expect(full.counts).toMatchObject({
    products: 49, variants: 85, preparedLines: 1559, variantsWithFractionalGrams: 79, alternativeBatches: 50,
  })
  const fresh = full.variants.filter(row => row.status === 'new')
  expect(fresh).toHaveLength(81)
  expect(new Set(fresh.map(row => row.productId)).size).toBe(48)
  const reused = full.variants.filter(row => row.status === 'matched')
  expect(reused.map(row => row.sku)).toEqual(sample.variants.map(row => row.sku))
}

test('RCP-18 • match four SKUs, add 81, preserve the local draft and trial through retry', async () => {
  const store = await openStore(undefined, studioClock)
  onTestFinished(() => store.close())
  const practice = await setupStudio(store)
  const { studio, siteId } = practice
  const { preview, referenceId } = await localEdit(practice)
  const before = await studio.read(siteId, baker)
  const raw = packageBytes(true)
  const full = await studio.preview(raw, siteId, owner)
  checkMatches(preview, full)
  const input = referenceInput(siteId, full)
  const receipt = await studio.save(input, owner)
  expect(await studio.save(input, owner)).toEqual(receipt)
  const replay = await studio.preview(raw, siteId, owner)
  expect(replay.variants.filter(row => row.status === 'matched')).toHaveLength(85)
  expect((await studio.save(referenceInput(siteId, replay), owner)).id).toBe(receipt.id)
  const book = await studio.read(siteId, baker)
  expect(book.references).toMatchObject([{ id: referenceId }, { id: receipt.id }])
  expect(book.drafts).toEqual(before.drafts)
  expect(book.trials).toEqual(before.trials)
  const merged = await studio.reference(receipt.id, baker)
  expect(new Set(merged.variants.map(row => row.sku)).size).toBe(85)
  expect(new Set(merged.guides.map(row => row.productId)).size).toBe(49)
}, 90000)

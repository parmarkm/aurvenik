import type { ReferenceMaterial, ReferenceVariant } from '../../../shared/reference'
import type { Amounts, Product, Variant } from './schema'
import { check, digest } from './validation'

type Labels = Map<string, string>

export function labelIndex(materials: ReferenceMaterial[]) {
  const labels = new Map(materials.map(({ ref, name }) => [ref, name]))
  check(labels.size === materials.length && new Set(labels.values()).size === materials.length,
    'materials', 'Use distinct source references and source labels.')
  return labels
}

function milligrams(grams: number, path: string) {
  const [whole, fraction = ''] = String(grams).split('.')
  const mg = Number(whole + fraction.padEnd(3, '0'))
  check(/^\d+$/.test(whole) && fraction.length <= 3 && Number.isSafeInteger(mg) && mg > 0,
    path, 'Use a positive number of grams precise to whole milligrams.')
  return mg
}

function amounts(data: Amounts, labels: Labels, path: string) {
  const sums = new Map<string, number>()
  const components = Object.entries(data.baseComponentInputs).flatMap(([component, rows]) =>
    rows.map(({ ref, material, basePrepared_mg: preparedMg }) => {
      check(labels.get(ref) === material, path + '.baseComponentInputs', 'Match each material reference and name.')
      sums.set(ref, (sums.get(ref) ?? 0) + preparedMg)
      return { component, ref, preparedMg }
    }))
  const totals = data.baseMaterialTotals.map((line, i) => {
    const { ref, basePrepared_mg: preparedMg, baseGross_mg: grossMg, starredStock } = line
    const row = path + '.baseMaterialTotals[' + i + ']'
    check(labels.get(ref) === line.material && sums.get(ref) === preparedMg,
      row, 'Match one prepared total to the sum of all allocations of that material.')
    check(grossMg >= preparedMg, row + '.baseGross_mg', 'Gross planning stock must cover the prepared mass.')
    sums.delete(ref)
    return { ref, preparedMg, grossMg, recoveryPct: line.r04YieldPct, starredStock }
  })
  check(!sums.size, path + '.baseMaterialTotals', 'Supply one total for every allocated material.')
  return { components, totals }
}

function missing(product: Product, variant: Variant) {
  const { oven, safety } = variant.equipment
  const gaps = []
  if (!variant.methodScope) gaps.push('Review the method scope.')
  if (!safety) gaps.push('Supply safety limits.')
  if (oven.enabled) {
    const programmes = oven.programmes ?? []
    if (!programmes.length || programmes.some(p => !p.steps.length)) gaps.push('Review the oven programme.')
    programmes.forEach(({ steps }, i) => steps.forEach((step, j) => {
      const where = `Oven programme ${i + 1}, step ${j + 1}`
      if (!step.durationMin) gaps.push(where + ' requires a total duration. A first check is insufficient.')
      if (!step.temperatureC) gaps.push(where + ' requires a temperature.')
    }))
  }
  if (product.chefGuide.flavourBPreparation) gaps.push('Review separate B ingredients and mappings before use.')
  return gaps
}

function canonical(_key: string, value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0))
}

function formulaHash(product: Product, variant: Variant) {
  const { chefGuide, assembly, benchInstructions, controlTrialSettings, additionalBatchOptions } = product
  return digest(JSON.stringify({
    chefGuide, assembly, benchInstructions, controlTrialSettings, additionalBatchOptions, variant,
  }, canonical))
}

function checkOptions(product: Product, labels: Labels, path: string) {
  const skus = new Set(product.variants.map(v => v.sourceSku))
  for (const [i, row] of product.additionalBatchOptions.entries()) {
    const key = path + '.additionalBatchOptions[' + i + ']'
    const sku = row.sourceSku ?? row.parentSku ?? row.baseSku
    check(sku ? typeof sku === 'string' && skus.has(sku) : skus.size === 1,
      key, 'Link the option to one variant of this product.')
    amounts(row, labels, key)
  }
  for (const row of product.assembly.rows) {
    check(row.quantity_mg.length === product.assembly.columns.length,
      path + '.assembly', 'Match the number of quantity columns to the stated basis.')
  }
}

export function variants(product: Product, labels: Labels): ReferenceVariant[] {
  const { sourceProductId: productId, proposedName, sourceName, range } = product
  const path = 'products.' + productId
  checkOptions(product, labels, path)
  return product.variants.map(variant => {
    const { sourceSku: sku, diet, controlYieldUnits: yieldUnits, equipment, methodScope = '', ...details } = variant
    const key = path + '.variants.' + sku
    const { components, totals } = amounts(variant, labels, key)
    const targetUnitMg = milligrams(variant.targetUnitG, key + '.targetUnitG')
    const refs = totals.filter(t => t.preparedMg % 1000).map(t => t.ref)
    const conflict = variant.wholeGramConflictRefs
    check(!conflict || (conflict.length === refs.length && refs.every(ref => conflict.includes(ref))),
      key + '.wholeGramConflictRefs', 'Recheck the fractional material totals.')
    return {
      productId, sku, name: proposedName || sourceName, sourceName, range, diet, yieldUnits, targetUnitMg,
      hash: formulaHash(product, variant), missing: missing(product, variant), components, totals,
      methodScope, equipment, details,
    }
  })
}

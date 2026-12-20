import type { Reference, ReferenceCounts, ReferenceGuide, ReferenceVariant, ReferenceWorksheet } from '../../../shared/reference'
import { pdf, picture, type Asset } from './assets'
import { readJson } from './json'
import { checkPages, readPages } from './pages'
import { parseFile, type FileData, type Picture, type Product } from './schema'
import { check, digest } from './validation'
import { labelIndex, variants } from './variants'
import { worksheets } from './worksheets'

export type ParsedReference = Reference & { assets: Asset[] }

function counts(file: FileData, rows: ReferenceVariant[], fields: number): ReferenceCounts {
  const lines = rows.flatMap(r => r.totals)
  const products = file.products.length
  const actual = {
    variants: rows.length, preparedLines: lines.length, products,
    fractionalGramLines: lines.filter(t => t.preparedMg % 1000).length,
    variantsWithFractionalGrams: rows.filter(v => v.totals.some(t => t.preparedMg % 1000)).length,
    variantsWithSubGramInputs: rows.filter(v => v.totals.some(t => t.preparedMg < 1000)).length,
    distinctSourceLabels: file.materials.length, pages: file.reference.pages.length,
    formFields: fields, formPages: Object.keys(file.forms.pages).length,
    coverImages: products, designSheets: products, trialVersions: 0, productionRecipes: 0,
    alternativeBatches: file.products.reduce((n, p) => n + p.additionalBatchOptions.length, 0),
  }
  for (const [key, value] of Object.entries(actual)) {
    check(file.counts[key] === value, 'counts.' + key, 'Recount the package. Expected ' + value + '.')
  }
  return actual
}

function illustration(meta: Picture, path: string, assets: Map<string, Asset>) {
  const asset = picture(meta, path)
  assets.set(asset.digest, asset)
  const { sourcePage, sourceBoxPt, role, width, height } = meta
  return { digest: asset.digest, sourcePage, sourceBoxPt, role, width, height }
}

function guide(row: Product, sheets: ReferenceWorksheet[], assets: Map<string, Asset>): ReferenceGuide {
  const { sourceProductId: productId, images, chefGuide, variants, ...details } = row
  const path = 'products.' + productId + '.images.'
  const cover = illustration(images.cover, path + 'cover', assets)
  const designSheet = illustration(images.designSheet, path + 'designSheet', assets)
  return {
    productId, cover: cover.digest, designSheet: designSheet.digest,
    first: row.r04Pages.first, last: row.r04Pages.last, worksheets: sheets,
    sections: { ...details, ...chefGuide, images: { cover, designSheet }, skus: variants.map(v => v.sourceSku) },
  }
}

function catalogue(file: FileData) {
  const materials = file.materials.map(m => ({ ref: m.sourceMaterialRef, name: m.sourceName }))
  const labels = labelIndex(materials)
  const products = new Set(file.products.map(p => p.sourceProductId))
  check(products.size === file.products.length, 'products', 'Use each source product ID once.')
  const rows = file.products.flatMap(p => variants(p, labels))
  check(new Set(rows.map(v => v.sku)).size === rows.length, 'products.variants', 'Use each SKU once.')
  return { materials, variants: rows }
}

export async function parseReference(raw: Uint8Array): Promise<ParsedReference> {
  const file = parseFile(readJson(raw))
  const { source, packageId, packageScope: scope, brand, siteLabel, readingGuide, module } = file
  const { originals, chapters, pages } = readPages(file)
  file.products.forEach(p => checkPages(p, originals))
  const { byProduct, widgets, fields } = worksheets(file, originals)
  const { materials, variants } = catalogue(file)
  const verified = counts(file, variants, fields)
  const assets = new Map<string, Asset>()
  const guides = file.products.map(p => guide(p, byProduct.get(p.sourceProductId)!, assets))
  const document = await pdf(file, widgets)
  assets.set(document.digest, document)
  return {
    digest: digest(raw), packageId, scope, master: source.masterSha256, revision: source.revision,
    counts: verified, materials, variants, guides, pages, chapters, pdf: document.digest,
    metadata: { source, brand, siteLabel, readingGuide, module }, assets: [...assets.values()],
  }
}

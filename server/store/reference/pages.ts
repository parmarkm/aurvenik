import type { FileData, Product } from './schema'
import { check } from './validation'

export function readPages({ source, reference, packageScope }: FileData) {
  const { pages } = reference
  const originals = new Set(pages.map(p => p.page))
  check(source.pageCount === pages.length && originals.size === pages.length,
    'reference.pages', 'Include each original page once and match the source page count.')
  if (packageScope === 'full') {
    check(source.masterPageCount === pages.length, 'source.masterPageCount', 'Include the complete guide.')
  }
  let previous = 0
  for (const [i, item] of pages.toSorted((a, b) => a.pdfPage - b.pdfPage).entries()) {
    check(item.pdfPage === i + 1 && item.page > previous && item.page <= source.masterPageCount,
      'reference.pages', 'Map original pages in order to PDF pages starting at 1.')
    check(item.relatedPages.every(n => n <= source.masterPageCount), 'reference.pages', 'Check related page numbers.')
    previous = item.page
  }
  const chapters = reference.contents.rows.map(([level, title, page]) => {
    check(originals.has(page), 'reference.contents.rows', 'Choose an included chapter page.')
    return { title, page, level }
  })
  return { originals, chapters, pages }
}

function mapped(value: unknown, originals: Set<number>, path: string) {
  if (value == null) return
  if (typeof value === 'object') {
    for (const item of Object.values(value)) mapped(item, originals, path)
    return
  }
  check(typeof value === 'number' && originals.has(value), path, 'Choose an original page included in the guide.')
}

function guidePages(value: unknown, originals: Set<number>, path: string) {
  if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      if (key === 'page' || key === 'templatePage' || key === 'sourcePageMap') mapped(item, originals, path + '.' + key)
      else guidePages(item, originals, path)
    }
  }
}

export function checkPages(product: Product, originals: Set<number>) {
  const path = 'products.' + product.sourceProductId + '.'
  const { first, last } = product.r04Pages
  check(last >= first && last - first < originals.size, path + 'r04Pages', 'Check the packet page range.')
  for (let page = first; page <= last; page++) {
    check(originals.has(page), path + 'r04Pages', 'Include the complete packet.')
  }
  mapped(product.r04Pages, originals, path + 'r04Pages')
  mapped(product.sourcePages, originals, path + 'sourcePages')
  mapped(product.appendixPages, originals, path + 'appendixPages')
  guidePages(product.chefGuide, originals, path + 'chefGuide')
  for (const variant of product.variants) {
    const row = path + 'variants.' + variant.sourceSku
    mapped(variant.sourcePages, originals, row + '.sourcePages')
    mapped(variant.equipment.sourcePages, originals, row + '.equipment.sourcePages')
  }
  for (const [key, image] of Object.entries(product.images)) {
    check(image.sourcePage >= first && image.sourcePage <= last,
      path + 'images.' + key + '.sourcePage', 'Choose a page inside this product packet.')
  }
}

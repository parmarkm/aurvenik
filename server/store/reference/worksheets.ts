import { isDeepStrictEqual } from 'node:util'
import type { ReferenceWorksheet } from '../../../shared/reference'
import type { FileData, Forms } from './schema'
import { check } from './validation'

type Grid = Forms['templates'][string][number]
type Definition = Forms['pages'][string]

function bindGrid(grid: Grid, next: () => string, path: string) {
  const { inputs, columns, multiline = [] } = grid
  check(new Set(inputs).size === inputs.length && inputs.every(i => i < columns.length),
    path + '.inputs', 'Use distinct zero-based input columns.')
  check(multiline.every(i => inputs.includes(i)), path + '.multiline', 'Choose input columns for notes.')
  const rows = grid.rows.map((row, i) => {
    check(row.length + inputs.length === columns.length, path + '.rows[' + i + ']', 'Match the printed columns.')
    const fields = new Map(inputs.map(col => [col, next()]))
    let printed = 0
    return columns.map((_, col) => fields.has(col)
      ? { field: fields.get(col)!, multiline: multiline.includes(col) }
      : { target: row[printed++] })
  })
  return { columns, rows }
}

function worksheet(forms: Forms, page: number, def: Definition, all: Set<string>) {
  const path = 'forms.pages.' + page
  const { section, fieldNames, fieldPrefix, fieldCount } = def
  const template = forms.templates[def.template]
  const title = forms.sectionTitles[section]
  check(Array.isArray(template) && typeof title === 'string', path, 'Supply the template and section title.')
  check(fieldNames ? !fieldPrefix && fieldNames.length === fieldCount : !!fieldPrefix,
    path, 'Supply either one name per field or a page prefix.')
  const names = new Set<string>()
  function next() {
    const name = fieldNames ? fieldNames[names.size] : fieldPrefix + String(names.size + 1).padStart(3, '0')
    check(name && !all.has(name), path, 'Use a unique name for every field.')
    all.add(name)
    names.add(name)
    return name
  }
  const grids = template.map(grid => bindGrid(grid, next, 'forms.templates.' + def.template))
  check(names.size === fieldCount, path + '.fieldCount', 'Match the number of input cells.')
  return { sheet: { section, title, page, grids }, names }
}

function forProducts({ forms, products }: FileData, pages: Map<number, ReferenceWorksheet>) {
  const byProduct = new Map<string, ReferenceWorksheet[]>()
  const unbound = new Set(pages.keys())
  for (const { sourceProductId: id, formPages } of products) {
    const path = 'forms.byProduct.' + id
    check(isDeepStrictEqual(forms.byProduct[id], formPages), path, 'Match this product’s form pages.')
    const sheets: ReferenceWorksheet[] = []
    for (const [section, list] of Object.entries(formPages)) {
      for (const page of list) {
        const sheet = pages.get(page)
        check(sheet?.section === section && !sheets.includes(sheet), path + '.' + section,
          'Choose the correct worksheet page once.')
        unbound.delete(page)
        sheets.push(sheet)
      }
    }
    byProduct.set(id, sheets)
  }
  check(byProduct.size === Object.keys(forms.byProduct).length, 'forms.byProduct', 'Remove unknown products.')
  const reusable = new Set(Object.values(forms.reusablePages ?? {}).flat())
  check([...unbound].every(pg => reusable.has(pg)), 'forms.pages', 'Link each worksheet to a product or reusable section.')
  return byProduct
}

export function worksheets(file: FileData, original: Set<number>) {
  const { forms } = file
  const fields = new Set<string>()
  const widgets = new Map<number, Set<string>>()
  const pages = new Map<number, ReferenceWorksheet>()
  const counts = new Map<string, number>()
  for (const [key, def] of Object.entries(forms.pages)) {
    const page = Number(key)
    check(original.has(page), 'forms.pages.' + key, 'Choose a page from this package.')
    const { sheet, names } = worksheet(forms, page, def, fields)
    pages.set(page, sheet)
    widgets.set(page, names)
    counts.set(sheet.section, (counts.get(sheet.section) ?? 0) + names.size)
  }
  check(isDeepStrictEqual(Object.fromEntries(counts), forms.fieldCountsBySection),
    'forms.fieldCountsBySection', 'Recount the input cells by section.')
  check(fields.size === forms.fieldCount && pages.size === forms.pageCount, 'forms', 'Recount pages and fields.')
  return { byProduct: forProducts(file, pages), widgets, fields: fields.size }
}

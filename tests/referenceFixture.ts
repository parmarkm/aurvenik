import { createHash } from 'node:crypto'

const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')

// A tiny synthetic guide. No private content, company IDs or imported files.
function pdf(first: number) {
  const pages = Array.from({ length: 57 - first }, (_, i) => first + i)
  const kids = pages.map((_, i) => (4 + i) + ' 0 R').join(' ')
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [3 0 R] >> >>',
    `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`,
    '<< /Type /Annot /Subtype /Widget /Rect [1 1 30 8] /FT /Tx /T (cream_001) /V () >>',
    ...pages.map(n => '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 210 297] /Resources <<>> ' +
      (n === 41 ? '/Annots [3 0 R] ' : '') + '>>'),
  ]
  let body = '%PDF-1.4\n'
  const offsets = objects.map((obj, i) => {
    const offset = body.length
    body += `${i + 1} 0 obj\n${obj}\nendobj\n`
    return String(offset).padStart(10, '0') + ' 00000 n \n'
  })
  const xref = body.length
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join('')}`
  return Buffer.from(body + `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
}

function image(sourcePage: number) {
  const base64 = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4n' +
    'ICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACP/EABQQAQAAA' +
    'AAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AP7//2Q=='
  return {
    sourcePage, base64, mimeType: 'image/jpeg', sha256: hash(Buffer.from(base64, 'base64')),
    width: 1, height: 1, sourceBoxPt: [0, 0, 1, 1], role: 'design_reference',
  }
}

function worksheets() {
  const template = { columns: ['Target', 'Notes'], inputs: [1], multiline: [1], rows: [[0]] }
  return {
    fieldCount: 1, pageCount: 1, fieldCountsBySection: { process: 1 },
    sectionTitles: { process: 'Process' }, byProduct: { F01: { process: [41] } },
    pages: { '41': { section: 'process', template: 'T1', fieldCount: 1, fieldPrefix: 'cream_' } },
    templates: { T1: [template] },
  }
}

function product() {
  const line = { ref: 'M01', material: 'Practice flour', basePrepared_mg: 500 }
  const variant = {
    sourceSku: 'NAF01V5', diet: 'V / eggless', controlYieldUnits: 1, targetUnitG: 500, nutritionServingG: 125,
    baseComponentInputs: { Base: [line] }, internalTransfers: [],
    baseMaterialTotals: [{ ...line, baseGross_mg: 1000, r04YieldPct: 100, starredStock: false }],
    wholeGramConflictRefs: ['M01'], methodScope: 'Practice only', sourcePages: { formula: [23] },
    equipment: { oven: { enabled: false }, proofer: { enabled: false }, safety: 'Review the limits.' },
    trialVersions: [], productionRecipe: null, productionHistory: [],
  }
  return {
    sourceProductId: 'F01', proposedName: 'Practice canopy', sourceName: 'Training cake', range: 'Cakes',
    r04Pages: { first: 23, last: 41, cream: 41 }, images: { cover: image(23), designSheet: image(41) },
    sourcePages: { bench: 23 }, formPages: { process: [41] },
    chefGuide: { sourcePageMap: { '3': 23 }, cream: { page: 41, steps: [{ instruction: 'Cream practice method.' }] } },
    assembly: { basis: 'Per cake', columns: ['500 g'], rows: [{ component: 'Base', quantity_mg: [500000] }] },
    variants: [variant], additionalBatchOptions: [], applicableStages: ['T01', 'T06', 'T07'],
  }
}

function pageData(page: number, pdfPage: number) {
  const text = page === 41 ? 'Cream training method' : 'Training page ' + page
  return { page, pdfPage, text, titles: [text], relatedPages: [], orientation: 'portrait' }
}

function referenceCounts(pages: number) {
  return {
    variants: 1, preparedLines: 1, fractionalGramLines: 1, variantsWithFractionalGrams: 1,
    variantsWithSubGramInputs: 1, products: 1, distinctSourceLabels: 1, pages, formFields: 1,
    formPages: 1, coverImages: 1, designSheets: 1, alternativeBatches: 0, trialVersions: 0, productionRecipes: 0,
  }
}

export function referenceFixture(full = false) {
  const first = full ? 1 : 8
  const bytes = pdf(first)
  const sha256 = hash(bytes)
  const pages = Array.from({ length: 57 - first }, (_, i) => pageData(first + i, i + 1))
  return {
    packageId: 'training.' + first, format: 'aurvenik.recipes.trials', schemaVersion: 1,
    packageScope: full ? 'full' : 'sample', module: {},
    source: {
      revision: 'R04', sha256, byteLength: bytes.length, pageCount: pages.length,
      masterSha256: hash(pdf(1)), masterPageCount: 56,
    },
    counts: referenceCounts(pages.length), forms: worksheets(), products: [product()],
    materials: [{ sourceMaterialRef: 'M01', sourceName: 'Practice flour' }],
    reference: {
      contents: { rows: [[1, 'Cream', 41]] }, pages,
      pdf: { sha256, mimeType: 'application/pdf', encoding: 'base64', base64: bytes.toString('base64') },
    },
  }
}

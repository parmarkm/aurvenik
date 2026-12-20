import { createHash } from 'node:crypto'
import { expect, test } from 'vitest'
import { referenceFixture } from '../../../tests/referenceFixture'
import { parseReference } from './index'

const bytes = (value: unknown) => Buffer.from(JSON.stringify(value))
const read = (value: unknown) => parseReference(bytes(value))

test('RCP-05, RCP-20 • reproducible counts, original page numbers, assets and blank worksheets', async () => {
  const fixture = referenceFixture()
  const book = await read(fixture)
  expect(await read(fixture)).toEqual(book)
  expect(book.counts).toEqual(fixture.counts)
  expect(book.assets).toHaveLength(2) // the same illustration serves both roles
  expect(book.pages.find(p => p.page === 41)).toMatchObject({ pdfPage: 34, text: 'Cream training method' })
  expect(book.guides[0].worksheets[0].grids[0].rows).toEqual([[{ target: 0 }, { field: 'cream_001', multiline: true }]])
  expect(book.variants[0].totals[0]).toMatchObject({ ref: 'M01', preparedMg: 500, grossMg: 1000 })
  expect(book.materials).toEqual([{ ref: 'M01', name: 'Practice flour' }])
  expect(JSON.stringify(book.guides)).not.toContain('base64')
}, 30000)

test('RCP-18 • the full guide keeps the master and formula independently of the excerpt and display name', async () => {
  const old = await read(referenceFixture())
  const file = referenceFixture(true)
  file.products[0].proposedName = 'Different local name'
  const full = await read(file)
  expect(full.pdf).not.toBe(old.pdf)
  expect(full.master).toBe(old.master)
  expect(full.pages.find(p => p.page === 41)?.pdfPage).toBe(41)
  expect(full.variants[0].hash).toBe(old.variants[0].hash)
  file.products[0].variants[0].baseComponentInputs.Base[0].basePrepared_mg = 650
  file.products[0].variants[0].baseMaterialTotals[0].basePrepared_mg = 650
  expect((await read(file)).variants[0].hash).not.toBe(old.variants[0].hash)
}, 30000)

test('reject staging data, invalid UTF-8, reserved and duplicate keys before business validation', async () => {
  const duplicate = '{"x":[{"key":"[{}]\\\"","k\\u0065y":42}]}'
  await expect(parseReference(Buffer.from(duplicate))).rejects.toThrow('duplicate key')
  await expect(parseReference(Buffer.from('{"__proto__":42}'))).rejects.toThrow('reserved key')
  await expect(parseReference(Buffer.from([0xff, 0xfe]))).rejects.toThrow('UTF-8')
  await expect(read({ format: 'staging' })).rejects.toThrow('Staging files')
  await expect(read({ ...referenceFixture(), schemaVersion: 2 })).rejects.toThrow('schemaVersion')
})

test('reject a corrupt package as a whole and locate its product, SKU and invalid quantity', async () => {
  const file = referenceFixture()
  const variant = file.products[0].variants[0]
  variant.baseComponentInputs.Base[0].basePrepared_mg = 0.5
  await expect(read(file)).rejects.toThrow(/F01.*NAF01V5.*basePrepared_mg/)
  variant.baseComponentInputs.Base[0].basePrepared_mg = 502
  await expect(read(file)).rejects.toThrow('baseMaterialTotals')
  variant.baseComponentInputs.Base[0].basePrepared_mg = 500
  variant.baseMaterialTotals[0].baseGross_mg = 499
  await expect(read(file)).rejects.toThrow('baseGross_mg')
  Object.assign(variant.baseComponentInputs.Base[0], { unit: 'kg' })
  await expect(read(file)).rejects.toThrow('baseComponentInputs')
})

test('reject unknown source labels, duplicate SKUs, forged counts, transfers charged twice and imported history', async () => {
  const file = referenceFixture()
  const variant = file.products[0].variants[0]
  await expect(read({ ...file, materials: [{ sourceMaterialRef: 'M02', sourceName: 'Other' }] }))
    .rejects.toThrow('material reference')
  await expect(read({ ...file, counts: { ...file.counts, variants: 2 } })).rejects.toThrow('counts.variants')
  file.products[0].variants.push(variant)
  await expect(read(file)).rejects.toThrow('SKU')
  file.products[0].variants.pop()
  Object.assign(variant, { internalTransfers: [{ deductAgain: true }] })
  await expect(read(file)).rejects.toThrow('deductAgain')
  Object.assign(variant, { internalTransfers: [], trialVersions: [{ signed: true }] })
  await expect(read(file)).rejects.toThrow('trialVersions')
  Object.assign(variant, { trialVersions: [], productionRecipe: { approved: true } })
  await expect(read(file)).rejects.toThrow('productionRecipe')
})

test('reject corrupt assets even with recomputed hashes', async () => {
  const file = referenceFixture()
  const cover = file.products[0].images.cover
  cover.sha256 = '0'.repeat(64)
  await expect(read(file)).rejects.toThrow('images.cover')
  const fake = Buffer.from('not a jpeg')
  cover.base64 = fake.toString('base64')
  cover.sha256 = createHash('sha256').update(fake).digest('hex')
  await expect(read(file)).rejects.toThrow('JPEG')
  const second = referenceFixture()
  second.source.byteLength++
  await expect(read(second)).rejects.toThrow('byte length')
  second.reference.pdf.sha256 = cover.sha256
  await expect(read(second)).rejects.toThrow('reference.pdf')
})

test('verify page maps, input indices, names and actual PDF widgets', async () => {
  const file = referenceFixture()
  file.reference.pages[0].pdfPage = 2
  await expect(read(file)).rejects.toThrow('reference.pages')
  file.reference.pages[0].pdfPage = 1
  file.forms.templates.T1[0].inputs = [2]
  await expect(read(file)).rejects.toThrow('inputs')
  file.forms.templates.T1[0].inputs = [1]
  const page = file.forms.pages[41]
  Object.assign(page, { fieldNames: ['wrong_field'], fieldPrefix: undefined })
  await expect(read(file)).rejects.toThrow('blank worksheet')
  Object.assign(page, { fieldNames: ['cream_001'] })
  expect((await read(file)).counts.formFields).toEqual(1)
}, 30000)

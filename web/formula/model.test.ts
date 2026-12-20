import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { blankFormula, blankIngredient, blankStep } from '../../shared/formula'
import type { StudioClient } from '../studioClient'
import { Estimate } from './Ingredients'
import { FormulaSummary } from './FormulaSummary'
import { candidates, latest, manual, openingPane, prepare, saveIssue, scannedSku, variant } from './model'

function draft(sku: string, unitMg: number, revision: number) {
  return {
    id: sku + '-' + revision, actor: 'baker', at: '2026-12-20', reason: 'Test',
    revision, formula: { ...blankFormula(sku, 'Test cake'), unitMg, diet: 'Eggless', productId: 'S01' },
  }
}

const drafts = [draft('S01V5', 500000, 1), draft('S01V5', 500000, 2), draft('S01V1', 1000000, 1)]
const client = { book: { drafts, references: [] } } as unknown as StudioClient

it('RCP-01 · offers only the latest matching variants when a prompt is ambiguous', () => {
  const request = { ...client, intent: { action: 'saveDraft', diet: 'eggless', name: 'Test cake' } as const }
  expect(prepare(request)).toBeUndefined()
  expect(candidates(request)).toEqual(drafts.slice(1))
  expect(latest(drafts)).toEqual(drafts.slice(1))
  const sized = { ...client, intent: { ...request.intent, grams: 500 } }
  expect(candidates(sized)).toEqual([drafts[1]])
  expect(manual(sized).formula.unitMg).toEqual(500000)
  expect(manual(sized).formula.name).toEqual('Test cake')
})

it('RCP-01 · makes copying photos explicit and requires a unique internal code and a reason', () => {
  const source = draft('S01V5', 500000, 2)
  source.formula.photos = ['a']
  source.formula.steps = [{ ...blankStep('1'), photos: ['b'] }]
  expect(variant(source, false).formula.photos).toEqual([])
  expect(variant(source, false).formula.steps[0].photos).toEqual([])
  expect(variant(source, true).formula.steps[0].photos).toEqual(['b'])
  expect(variant(source, true).formula.sku).toBe('')
  expect(saveIssue(variant(source, true).formula, 'Test')).toMatch(/code/)
  expect(saveIssue(source.formula, '')).toMatch(/reason/)
})

it('RCP-02, 03 · prompt opens the same editor and takes an explicit SKU over a partial match', () => {
  const pick = { ...client, intent: { action: 'previewPick', sku: 'S01V5' } as const }
  expect(prepare(pick)?.formula).toEqual(drafts[1].formula)
  expect(openingPane(pick)).toEqual('Check pick')
  const method = { ...client, intent: { action: 'saveProgramme', productId: 'S01' } as const }
  expect(prepare(method)).toBeUndefined()
  expect(openingPane(method)).toEqual('Programme')
})

it('RCP-15 · chef and printed recipe preserve units and render safety checks and corrections without raw HTML', () => {
  const formula = { ...draft('S01V5', 500000, 2).formula, limits: 'Reject expired lots',
    steps: [{ ...blankStep('1'), action: 'Mix <script>', correction: 'Discard' }],
    ingredients: [{ ...blankIngredient('a'), material: 'Powder', quantity: 500 }] }
  const html = renderToStaticMarkup(createElement(FormulaSummary, { formula }))
  expect(html).toContain('500 mg')
  expect(html).toContain('Reject expired lots')
  expect(html).toContain('Discard')
  expect(html).not.toContain('<script>')
  expect(html).not.toContain('Usable')
})

it('accepts keyboard and Code 128 SKU input while leaving retail scans separate', () => {
  expect(scannedSku(']C0test03')).toBe('TEST03')
  expect(scannedSku(' TEST03 ')).toBe('TEST03')
  expect(scannedSku(']C10112345678901234')).toBeUndefined()
  expect(scannedSku('1234567890123')).toBeUndefined()
})

it('shows only matched packaging and mass units in the pick estimate', () => {
  const materials = [
    { code: 'BOX', kind: 'packaging' as const, name: 'Wrap', available: 24 },
    { code: 'POWDER', kind: 'ingredient' as const, name: 'Practice powder', available: 680 },
  ]
  const screen = { ...client, book: { ...client.book, materials } }
  const formula = { ...drafts[0].formula, ingredients: [
    { ...blankIngredient('1'), code: 'BOX', material: 'Wrap', unit: 'count' as const },
    { ...blankIngredient('2'), code: 'POWDER', material: 'Practice powder' },
  ] }
  const html = renderToStaticMarkup(createElement(Estimate, { formula, client: screen, update: () => undefined }))
  expect(html).toContain('24 count')
  expect(html).toContain('680 mg')
})

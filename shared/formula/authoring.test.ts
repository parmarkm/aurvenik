import { describe, expect, it } from 'vitest'
import { blankFormula, blankIngredient, blankStage, blankStep, formulaDiff, formulaSchema,
  fromLegacy, pinFormula, previewPick, trialBlockers, type Ingredient } from './index'

function mix(ingredients: Ingredient[]) {
  return {
    ...blankFormula('TEST01', 'Practice biscuits'), diet: 'Eggless', unitMg: 500000, limits: 'Check lot labels',
    ingredients, steps: [{ ...blankStep('blend'), component: 'Base', action: 'Blend' }],
  }
}

function line(id: string, component: string, material: string, quantity: number) {
  return { ...blankIngredient(id), component, material, quantity }
}

describe('RCP-01 · private drafts', () => {
  it('accepts an incomplete draft and keeps menu, price and results out of the contract', () => {
    const draft = blankFormula('TEST01', 'Practice')
    expect(formulaSchema.parse(draft)).toEqual(draft)
    expect(trialBlockers(draft)).toContain('Specify dietary status')
    expect(formulaSchema.safeParse({ ...draft, price: 100 }).success).toBe(false)
    expect(formulaSchema.safeParse({ ...draft, sku: '12345678' }).success).toBe(false)
    expect(formulaSchema.safeParse({ ...draft, steps: [{ id: '1', actual: 90 }] }).success).toBe(false)
  })

  it('copies legacy grams and packaging at the source yield without mutating it', () => {
    const source = { productId: 'tea', revision: 6, yieldUnits: 4, ingredients: [{ id: 'a', name: 'Leaf', grams: 6 }],
      packaging: [{ name: 'Cup', units: 1 }] }
    const result = fromLegacy(source, 'TEA1', 'Tea')
    expect(result).toMatchObject({ yieldUnits: 4, packing: '1 × Cup per unit', ingredients: [{ quantity: 6000 }, { quantity: 4, unit: 'count' }] })
    result.ingredients[0].quantity = 500
    expect(fromLegacy(source, 'TEA1', 'Tea').ingredients[0].quantity).toEqual(6000)
    expect(source.revision).toBe(6)
  })
})

describe('RCP-02 · raw requirements', () => {
  it('sums split allocations, preserves fractional grams and skips internal transfers exactly once', () => {
    const base = mix([line('a', 'Base', 'Sugar', 45000), line('b', 'Sauce', 'Sugar', 8000),
      line('c', 'Sauce', 'Gum', 500), { ...line('d', 'Finish', 'Prepared sauce', 8000), transferFrom: 'Sauce' }])
    const original = structuredClone(base)
    expect(previewPick(base).map(r => r.prepared)).toEqual([53000, 500])
    expect(previewPick(base, 2).map(r => r.prepared)).toEqual([106000, 1000])
    expect(previewPick(base)).toEqual(previewPick(base))
    expect(base).toEqual(original)
    base.ingredients[0].transferFrom = 'Finish'
    base.ingredients[1].transferFrom = 'Base'
    expect(() => previewPick(base)).toThrow(/Circular/)
    expect(formulaSchema.safeParse(base).success).toBe(false)
  })

  it('pins a nested batch by revision and rejects circular nesting', () => {
    const source = mix([line('a', 'Base', 'Sugar', 750)])
    const target = pinFormula(blankFormula('B02', 'Test mix'), source, 2, 'batch')
    expect(target.ingredients[0].source).toEqual([{ sku: 'TEST01', revision: 2 }])
    source.ingredients[0].quantity = 900
    expect(previewPick(target)[0].prepared).toEqual(750)
    expect(() => pinFormula(source, target, 1, 'other')).toThrow(/Circular/)
  })
})

describe('RCP-02 · purchasing estimates', () => {
  it('separates recovery, reserve, working extras and usable stock before rounding the shortage to packs', () => {
    const base = mix([{ ...line('a', 'Fruit', 'Cherries', 111000), code: 'FRUIT1', recoveryBps: 9000,
      allowanceBps: 500, extra: 84000, reserve: 2000, pack: 50000 }])
    expect(previewPick(base, 1, { FRUIT1: 100000 })[0]).toMatchObject({
      prepared: 111000, gross: 123334, allowance: 6167, reserve: 2000, extra: 84000,
      required: 215501, available: 100000, shortage: 115501, packs: 3, buy: 150000,
    })
    expect(previewPick(base)[0].available).toBeUndefined()
    expect(previewPick(base)[0].shortage).toBeUndefined()
  })

  it('requires reviewed conversions and rejects unrepresentable quantities', () => {
    const volume = { ...line('v', 'Base', 'Juice', 2), unit: 'ml' as const, code: 'JU1' }
    const base = mix([volume])
    expect(previewPick(base, 1, { JU1: 5000 })[0]).toMatchObject({ unit: 'ml', prepared: 2, available: undefined })
    volume.mgPerUnit = 1050
    expect(() => previewPick(base)).toThrow(/conversion/)
    volume.conversion = 'Verified density'
    expect(previewPick(base)[0]).toMatchObject({ unit: 'mg', prepared: 2100 })
    base.yieldUnits = 3
    expect(() => previewPick(base, 2.5)).toThrow(/yield/)
    expect(() => previewPick(mix([line('a', 'Base', 'Sugar', 0.5)]))).toThrow()
    expect(() => previewPick({ ...mix([line('a', 'Base', 'Sugar', 1)]), yieldUnits: 2 }, 1)).toThrow(/fraction/)
  })
})

describe('RCP-03, RCP-17 · targets and changed settings', () => {
  it('stores proof and two ordered heating stages without creating actuals', () => {
    const f = mix([line('a', 'Base', 'Flour', 20000)])
    expect(trialBlockers(f)).toEqual([])
    f.programme = { ...f.programme, oven: 'XEFR-06EU-ELRV', proofer: 'XEKPT-10EU-C', proof: 'Observe rise',
      stages: [{ ...blankStage('s1'), temperature: 185, min: 8, max: 8 },
        { ...blankStage('s2'), temperature: 170, min: 15, max: 22 }] }
    const saved = formulaSchema.parse(f)
    expect(saved.programme).toEqual(f.programme)
    expect(JSON.stringify(saved)).not.toMatch(/actual/i)
    const repeat = structuredClone(saved)
    repeat.programme.stages[1].temperature = 175
    expect(formulaDiff(saved, repeat)).toMatchObject([
      { path: 'programme.stages[1].temperature', before: '170°C', after: '175°C' },
    ])
    repeat.ingredients[0].quantity = 21000
    expect(formulaDiff(saved, repeat)[0]).toMatchObject({ before: '20000 mg', after: '21000 mg' })
    expect(saved.ingredients[0].quantity).toBe(20000)
    saved.programme.stages = [{ ...blankStage('s3'), firstCheck: '9' }]
    expect(trialBlockers(saved).join(' ')).toMatch(/duration/)
  })
})

it('keeps counted packaging distinct from measured ingredients throughout a scaled pick', () => {
  const boxes = { ...line('p1', 'Packing', 'Box', 3), unit: 'count' as const, code: 'PK1', pack: 10 }
  const f = mix([boxes])
  expect(previewPick(f, 2, { PK1: 2 })).toMatchObject([{
    unit: 'count', prepared: 6, gross: 6, shortage: 4, packs: 1, buy: 10,
  }])
  expect(formulaSchema.safeParse(mix([{ ...boxes, quantity: 1.2 }])).success).toBe(false)
  const weighed = { ...boxes, material: 'Fruit', code: 'FRUIT1', mgPerUnit: 5000, conversion: 'Weighed' }
  expect(() => previewPick({ ...mix([weighed]), yieldUnits: 2 }, 1)).toThrow(/fraction/)
})

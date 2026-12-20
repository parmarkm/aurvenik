import { expect, it } from 'vitest'
import type { Reference, ReferenceVariant } from '../reference'
import { formulaSchema, fromReference, previewPick, trialBlockers } from './index'

function sample() {
  const variant: ReferenceVariant = {
    sku: 'TEST3', productId: 'F03', name: 'Practice biscuit', sourceName: 'Sample', range: 'Test',
    diet: 'Eggless', yieldUnits: 1, targetUnitMg: 40000, hash: 'test', missing: [], methodScope: 'Practice',
    components: [{ component: 'Sauce', ref: 'M1', preparedMg: 16000 }],
    totals: [{ ref: 'M1', preparedMg: 16000, grossMg: 100000, recoveryPct: 100, starredStock: true }],
    equipment: { oven: { enabled: false }, proofer: { enabled: false }, safety: 'Verify lots' },
    details: {
      nutritionServingG: 20,
      internalTransfers: [{ from: 'Sauce', to: 'Finish', material: 'Sauce', quantity_mg: 4000, deductAgain: false }],
    },
  }
  const sections = { sourceMethods: [{ section: 'Sauce', steps: [{ instruction: 'Stir' }] }],
    cream: { steps: [{ instruction: 'Blend' }] }, quality: { steps: [{ heading: 'Pack checks', instruction: 'Dry' }] } }
  const reference = {
    guides: [{ productId: 'F03', sections }], materials: [{ ref: 'M1', name: 'Test ingredient' }], variants: [variant],
  } as unknown as Reference
  return { reference, variant }
}

it('RCP-02 · preserves source totals and a separate working pool without charging transferred sauce twice', () => {
  const { reference, variant } = sample()
  const f = fromReference(reference, variant, { M1: 'MIX1' })
  expect(formulaSchema.parse(f)).toEqual(f)
  expect(f.servings).toBe(2)
  expect(f.steps.map(s => s.action)).toEqual(['Stir', 'Blend'])
  expect(f.packing).toBe('Dry')
  expect(f.ingredients[1].transferFrom).toBe('Sauce')
  expect(previewPick(f)).toMatchObject([{
    prepared: 16000, code: 'MIX1', gross: 16000, extra: 84000, required: 100000,
    referencePrepared: 16000, referenceGross: 100000,
  }])
  f.ingredients[0].quantity = 17000
  expect(reference.variants[0].components[0].preparedMg).toBe(16000)
})

it('RCP-03 · a first check without a duration remains open for review', () => {
  const { reference, variant } = sample()
  expect(trialBlockers(fromReference(reference, variant))).toEqual([])
  variant.equipment.oven = { enabled: true, model: 'Practice oven', programmes: [{
    component: 'Base', steps: [{ temperatureC: 160, firstCheckMin: 9, fanSetting: 1, steamInput: 0 }],
  }] }
  const f = fromReference(reference, variant)
  expect(f.programme.stages[0]).toMatchObject({ firstCheck: '9', min: 0, max: 0, steam: '0' })
  expect(trialBlockers(f)).toEqual([expect.stringContaining('duration')])
})

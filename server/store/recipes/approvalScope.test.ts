import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test } from 'vitest'
import type { Recipe } from '../../../shared/recipes'
import { initializeClearance } from './approvalRows'
import { approvalService, eligibility } from './approval'

test('OB-02C-P01/P02 resolve exact product, material and installation, independent of names', async () => {
  const { read, api, actor, input, change } = await fixture()
  const initial = await read()
  const otherInstallation = await fixture()
  expect((await otherInstallation.read()).installationId).not.toBe(initial.installationId)
  const proposal = { ...input, installationId: initial.installationId, decisionRevision: 0, operationId: randomUUID(),
    confirmed: true, target: 'approved', packaging: 'none' } as const
  await expect(otherInstallation.api.setSaleRecipeApproval(proposal, actor)).rejects.toMatchObject({ statusCode: 409 })
  const send = () => api.setSaleRecipeApproval(proposal, actor)
  await expect(send()).rejects.toThrow('yield')
  change.setYield(1000)
  await expect(send()).rejects.toThrow('yield')
  change.setYield(1)
  await expect(send()).rejects.toThrow('identities')
  change.map()
  change.setLines([])
  await expect(send()).rejects.toThrow('ingredients')
  change.setLines([{ id: 'beans', name: 'Beans', grams: 18 }])
  await send()
  expect((await read()).state).toBe('approved')
  const other = await api.readSaleRecipeApproval({ ...input, productId: 'large' }, actor)
  expect(other).toMatchObject({ name: 'Latte', state: 'pending', history: [] })
})

async function fixture() {
  const client = new PGlite()
  onTestFinished(() => client.close())
  const db = drizzle(client)
  await initializeClearance(db)
  const product = { name: 'Latte', category: 'Café', active: true, price: 100, stockMode: 'made-to-order' as const }
  const actor = { username: 'owner', role: 'admin' as const, current: () => true }
  const input = { version: 1, menuRevision: 0, productId: 'small', recipeRevision: 1 } as const
  let ingredients: Recipe['ingredients'] = [{ id: 'beans', name: 'Beans', grams: 18 }]
  let yieldUnits: number | undefined
  let mapped = false
  const api = approvalService(db, {
    clock: () => new Date(), menu: async () => ({ revision: 0, products: ['small', 'large'].map(id => ({ ...product, id })) }),
    recipe: async (_, productId) => ({ productId, revision: 1, yieldUnits, ingredients }),
    validMaterials: async () => mapped,
  })
  const read = () => api.readSaleRecipeApproval(input, actor)
  return { db, product, read, api, actor, input, change: {
    setYield(value: number) { yieldUnits = value },
    map() { mapped = true },
    setLines(value: Recipe['ingredients']) { ingredients = value },
  } }
}

test('OB-02C-02 a sale cannot borrow another product’s clearance or bypass recipe checks', async () => {
  const { db, api, read, input, change, product, actor } = await fixture()
  change.map()
  change.setYield(1)
  const { recipe, installationId } = await read()
  const item = { ...product, id: input.productId }
  const valid = async () => true
  const proposal = { ...input, installationId, decisionRevision: 0, operationId: randomUUID(),
    confirmed: true, target: 'approved', packaging: 'none' } as const
  await api.setSaleRecipeApproval(proposal, actor)
  expect(await eligibility(db, item, recipe, valid)).toMatchObject({ operationId: proposal.operationId })
  expect(await eligibility(db, { ...item, id: 'large' }, { ...recipe, productId: 'large' }, valid)).toBe('REVIEW_REQUIRED')
  expect(await eligibility(db, item, { ...recipe, yieldUnits: 0 }, valid)).toBe('INVALID_YIELD')
  expect(await eligibility(db, item, recipe, async () => false)).toBe('MATERIAL_UNMAPPED')
  for (const other of [{ ...item, active: false }, { ...item, stockMode: 'purchased' as const }]) {
    expect(typeof await eligibility(db, other, recipe, valid)).toBe('string')
  }
  const packaging = [{ name: 'Cup', units: 1 }]
  expect(await eligibility(db, item, { ...recipe, packaging }, valid)).toBe('PACKAGING_UNRESOLVED')
})

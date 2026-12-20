import type { SupplyService } from '../server/ports/supply'
import type { SupplyInput } from '../shared/supply'
import { randomUUID } from 'node:crypto'
import { blankFormula, blankIngredient, blankStep } from '../shared/formula'
import type { StudioChange, StudioInput, StudioPreview } from '../shared/studio'
import type { openStore } from '../server/store'
import { prepareSites } from './sites-fixture'

export const owner = { username: 'fixture-owner', role: 'admin' } as const
export const baker = { username: 'fixture-baker', role: 'chef' } as const
export const reviewer = { username: 'fixture-review', role: 'executive-chef' } as const
export const studioClock = () => new Date('2026-12-20T08:00:00Z')

export async function setupStudio(store: Awaited<ReturnType<typeof openStore>>) {
  await store.directory.setup({ operationId: randomUUID(), username: owner.username, password: randomUUID() })
  for (const [index, user] of [baker, reviewer].entries()) {
    await store.directory.save({
      operationId: randomUUID(), ...user, password: randomUUID(), revision: index + 1, active: true,
    }, owner.username)
  }
  const { company, bakery, cafe } = await prepareSites(store)
  const stamp = { directoryRevision: 3, companyId: company.id }
  const mapping = { bakeryId: bakery.id, outletId: cafe.id }
  await store.workforce.save({
    ...stamp, revision: 0, id: randomUUID(), change: { kind: 'mapping', mapping },
  }, owner.username)
  const assign = (recipeTrial: boolean, revision: number) => store.workforce.save({
    ...stamp, revision, id: randomUUID(), change: { kind: 'employee', employee: {
      code: 'B01', name: 'Test baker', username: baker.username, active: true, duties: ['materialReceipt'],
      job: 'Bakery', recipeTrial,
    } },
  }, owner.username)
  await assign(true, 1)
  return { siteId: bakery.id, cafeId: cafe.id, assign, studio: store.studio }
}

export function studioInput(siteId: string, revision: number, change: StudioChange): StudioInput {
  return { siteId, revision, change, operationId: randomUUID() }
}

export function referenceInput(siteId: string, preview: StudioPreview, mappings: Record<string, string> = {}) {
  const { token, digest, variants, revision } = preview
  const skus = variants.map(row => row.sku)
  return studioInput(siteId, revision, { action: 'commitReference', token, digest, skus, mappings })
}

export function studioFormula(sku = 'TRIAL01') {
  return {
    ...blankFormula(sku, 'Practice canopy'), diet: 'Eggless', unitMg: 500000, productId: 'F01',
    limits: 'Check temperature', allergens: 'Gluten', geometry: '20 cm', portion: 'One cake', servings: 4,
    taste: 'Mild', design: 'Even layers', finish: 'Smooth', packing: 'Box', holding: 'Keep cold',
    dispatch: 'Cold van', acceptance: 'Smooth surface', workingStock: '50 g reserve',
    ingredients: [{ ...blankIngredient('flour'), component: 'Base', material: 'Practice flour', quantity: 500 }],
    steps: [{ ...blankStep('mix'), component: 'Base', station: 'Bench', tools: 'Whisk', inputs: 'Flour',
      action: 'Mix', target: 'Smooth', time: '2 minutes', endpoint: 'Even', tolerance: '5 seconds',
      check: 'Texture', correction: 'Remake', critical: true }],
  }
}

async function historical(supply: SupplyService, siteId: string) {
  const receiptId = randomUUID()
  const delivery: SupplyInput = {
    operationId: receiptId, siteId, revision: 0, change: {
      action: 'delivery', supplier: 'Test', reference: siteId, code: 'ING-0001', lot: 'L-1',
      date: '2026-12-20', accepted: 10000, damaged: 0,
    },
  }
  await supply.save(delivery, owner)
  const issue = (revision: number): SupplyInput => ({
    operationId: randomUUID(), siteId, revision, change: {
      action: 'issue', trial: 'Same operator label', receiptId, quantity: 500, reason: 'Test stock',
    },
  })
  const first = await supply.save(issue(1), owner)
  const second = await supply.save(issue(2), owner)
  return { first, second, receiptId }
}

export async function setupTrialStock(store: Awaited<ReturnType<typeof openStore>>) {
  const { studio, siteId, cafeId } = await setupStudio(store)
  const prior = await historical(store.supply, siteId)
  const other = await historical(store.supply, cafeId)
  const formula = studioFormula()
  formula.ingredients[0].code = 'ING-0001'
  const { id: draftId } = await studio.save(studioInput(siteId, 0, {
    action: 'saveDraft', formula, expected: 0, reason: 'Practice',
  }), baker)
  const run = (revision: number) => studio.save(studioInput(siteId, revision, {
    action: 'startTrial', draftId, draftRevision: 1, stage: 'T01', branch: 'A', load: 'Control', change: '',
  }), baker)
  const { id: runId } = await run(1)
  const { id: repeatId } = await run(2)
  const link = (issueId: string, revision = 3, id = runId) => studioInput(siteId, revision, {
    action: 'linkTrialIssue', issueId, runId: id, reason: 'Checked original stock slips',
  })
  return { ...store, prior, other, siteId, runId, repeatId, link }
}

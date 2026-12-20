import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { SupplyInput } from '../../../shared/supply'
import { baker, owner, reviewer, setupStudio, setupTrialStock, studioClock, studioFormula, studioInput } from '../../../tests/studioFixture'
import { openStore } from '../index'

async function practice() {
  const store = await openStore(undefined, studioClock)
  onTestFinished(() => store.close())
  return setupTrialStock(store)
}

test('P05 handoff requires individual, same-site Owner review and never moves stock', async () => {
  const { link, prior, other, studio, activity, supply, siteId, runId, repeatId } = await practice()
  const stock = await supply.read(owner)
  const issueId = prior.first.operationId
  const input = link(issueId)
  await expect(studio.save(input, reviewer)).rejects.toMatchObject({ statusCode: 403 })
  await expect(studio.save(link(prior.receiptId), owner)).rejects.toMatchObject({ statusCode: 409 })
  await expect(studio.save(link(other.first.operationId), owner)).rejects.toMatchObject({ statusCode: 409 })
  await expect(studio.save(link(issueId, 3, randomUUID()), owner)).rejects.toMatchObject({ statusCode: 409 })
  const [saved, replay] = await Promise.all([studio.save(input, owner), studio.save(input, owner)])
  expect(saved).toEqual(replay)
  expect((await activity.read({ search: saved.operationId })).events).toHaveLength(1)
  const book = await studio.read(siteId, owner)
  expect(book.links).toMatchObject([{ issueId, runId, actor: owner.username }])
  await expect(studio.save(link(issueId, 4, repeatId), owner)).rejects.toMatchObject({ statusCode: 409 })
  await studio.save(link(prior.second.operationId, 4), owner)
  expect((await studio.read(siteId, owner)).links.map(link => link.runId)).toEqual([runId, runId])
  expect(await supply.read(owner)).toEqual(stock)
})

test('P05 handoff pins new issues to an assigned open run across closure and return', async () => {
  const { prior, studio, supply, siteId, runId, link, repeatId } = await practice()
  const input: SupplyInput = {
    operationId: randomUUID(), revision: 3, siteId, change: {
      action: 'issue', trial: 'Reference', runId, receiptId: prior.receiptId, quantity: 500, reason: 'Practice',
    },
  }
  await expect(supply.save(input, owner)).rejects.toMatchObject({ statusCode: 409 })
  const saved = await supply.save(input, baker)
  const issueId = saved.operationId
  await expect(studio.save(link(issueId, 3, repeatId), owner)).rejects.toMatchObject({ statusCode: 409 })
  await studio.save(studioInput(siteId, 3, {
    action: 'recordDecision', runId, revision: 1, decision: { outcome: 'Abandon', reason: 'Test', next: 'Return stock' },
  }), baker)
  expect(await supply.save(input, baker)).toEqual(saved)
  await expect(supply.save({ ...input, operationId: randomUUID(), revision: 4 }, baker)).rejects.toMatchObject({ statusCode: 409 })
  const close: SupplyInput = {
    operationId: randomUUID(), revision: 4, siteId, change: {
      action: 'reconcile', issueId, returned: 250, discarded: 100, safe: true, cancelled: true, reason: 'Checked',
    },
  }
  expect(await supply.save(close, baker)).toEqual(await supply.save(close, baker))
  expect((await supply.read(baker)).lots).toMatchObject([{ available: 8750 }])
})

test('after the first run, a legacy issue can retry but another unbound label cannot issue stock', async () => {
  const { prior, supply, siteId } = await practice()
  const { operationId, change } = prior.first
  const original = { change, siteId, operationId, revision: 1 }
  expect(await supply.save(original, owner)).toEqual(prior.first)
  const another = { ...original, operationId: randomUUID(), revision: 3 }
  await expect(supply.save(another, owner)).rejects.toMatchObject({ statusCode: 409 })
})

test('material mappings require measured mass for ingredients and exact counts for packaging', async () => {
  const store = await openStore(undefined, studioClock)
  onTestFinished(() => store.close())
  const { siteId, studio } = await setupStudio(store)
  const formula = studioFormula()
  const save = () => studio.save(studioInput(siteId, 0, {
    action: 'saveDraft', expected: 0, reason: 'Practice', formula,
  }), owner)
  const ingredient = formula.ingredients[0]
  ingredient.code = 'ING-0001'
  ingredient.unit = 'ml'
  await expect(save()).rejects.toMatchObject({ statusCode: 409 })
  ingredient.mgPerUnit = 1200
  ingredient.conversion = 'Measured density at mixing temperature.'
  const liner = { ...ingredient, id: 'liner', code: 'PKG-0001', unit: 'mg' as const, mgPerUnit: 0, conversion: '' }
  formula.ingredients.push(liner)
  await expect(save()).rejects.toMatchObject({ statusCode: 409 })
  formula.ingredients[1].unit = 'count'
  expect((await save()).revision).toBe(1)
})

test('a real lot with an unrelated material cannot be charged to a frozen specification', async () => {
  const { supply, siteId, runId } = await practice()
  const receiptId = randomUUID()
  await supply.save({
    operationId: receiptId, revision: 3, siteId, change: {
      action: 'delivery', reference: 'Another lot', supplier: 'Test', date: '2026-12-20', lot: 'Box',
      code: 'PKG-0001', accepted: 1, damaged: 0,
    },
  }, owner)
  await expect(supply.save({
    operationId: randomUUID(), revision: 4, siteId, change: {
      action: 'issue', receiptId, runId, quantity: 1, trial: 'Test', reason: 'Unrelated packaging',
    },
  }, baker)).rejects.toMatchObject({ statusCode: 409 })
})

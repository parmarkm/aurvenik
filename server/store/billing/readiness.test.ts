import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { approveRecipe } from '../../../tests/cleared-sale'
import { advanceBooking, draftAdvance } from '../../../tests/advanceFixture'
import { walkIn } from '../../../tests/billingFixture'
import { practice } from '../../../tests/posSetup'

test('OB-02C-07 Billing requires a new proof after reapproval even when price and recipe match', async () => {
  const { store, owner, cafe, draft } = await practice()
  const input = await draft({ kind: 'issue', order: walkIn(cafe.id) })
  const prior = await store.billing.preview(input, owner)
  const query = { version: 1 as const, productId: 'coffee', recipeRevision: 1, menuRevision: 0 }
  const reviewer = { ...owner, current: () => true }
  const { installationId, decisionRevision } = await store.recipes.readSaleRecipeApproval(query, reviewer)
  await store.recipes.setSaleRecipeApproval({
    ...query, installationId, decisionRevision, target: 'revoked', reason: 'Ingredient check',
    operationId: randomUUID(), confirmed: true,
  }, reviewer)
  await expect(store.billing.preview(input, owner)).rejects.toThrow(/Owner review/)
  await approveRecipe(store, 'coffee')
  await expect(store.billing.save({ ...input, proof: prior.proof }, owner)).rejects.toMatchObject({ statusCode: 409 })
  const current = await store.billing.preview(input, owner)
  expect(current.document?.totals).toEqual(prior.document?.totals)
  expect(current.proof).not.toBe(prior.proof)
  const request = { ...input, proof: current.proof }
  const result = await store.billing.save(request, owner)
  expect(await store.billing.save(request, owner)).toEqual(result)
  const use = (await store.inventory.read()).movements.filter(m => m.sale)
  expect(use).toHaveLength(2)
  expect(use.every(m => m.sale?.clearance?.decisionRevision === 3)).toBe(true)
}, 90000)

test('OB-02C-07 a changed recipe stops collection without undoing the booking advance', async () => {
  const team = await practice()
  const { store, owner, proposal, advance } = team
  const booking = await advanceBooking(team)
  const draft = draftAdvance(booking.id)
  const { proof } = await store.advances.preview(draft, owner)
  await store.advances.save({ ...draft, proof }, owner)
  const book = await store.books.books()
  await store.recipes.save({ productId: 'coffee', menuRevision: 0, revision: 1, operationId: randomUUID(),
    change: { action: 'yield', units: 2 } })
  advance(1)
  const fulfil = { kind: 'fulfil', original: booking.id } as const
  await expect(proposal(fulfil)).rejects.toThrow(/Owner review/)
  expect(await store.books.books()).toEqual(book)
  expect((await store.today()).count).toBe(0)
  await approveRecipe(store, 'coffee')
  const approved = await proposal(fulfil)
  const paid = await store.billing.save(approved, owner)
  expect(await store.billing.save(approved, owner)).toEqual(paid)
  expect((await store.today()).count).toBe(1)
}, 90000)

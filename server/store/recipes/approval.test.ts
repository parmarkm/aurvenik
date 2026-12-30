import { randomUUID } from 'node:crypto'
import { cp, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import type { SaleApproval, SaleDecision } from '../../../shared/recipes/approval'
import type { RecipeEdit } from '../../../shared/recipes'
import { openStore } from '../index'

const clock = () => new Date('2026-12-30T12:30:00Z')
const owner = { username: 'test-owner', role: 'admin' as const, current: () => true }
const review = { version: 1, menuRevision: 0, productId: 'coffee', recipeRevision: 1 } as const
const conflict = { statusCode: 409 }

function command(view: SaleApproval, reason?: string): SaleDecision {
  const { version, productId, menuRevision, recipeRevision, installationId, decisionRevision } = view
  const base = { version, productId, menuRevision, recipeRevision, installationId, decisionRevision,
    confirmed: true as const, operationId: randomUUID() }
  return reason ? { ...base, target: 'revoked', reason } :
    { ...base, target: 'approved', packaging: view.recipe.packaging?.length ? 'tracked' : 'none' }
}

async function setup() {
  const store = await openStore(undefined, clock, true)
  onTestFinished(() => store.close())
  const { readSaleRecipeApproval: read, setSaleRecipeApproval: send } = store.recipes
  const edit = (revision: number, change: RecipeEdit['change']) => store.recipes.save({
    operationId: randomUUID(), revision, menuRevision: 0, productId: 'coffee', change,
  })
  return { store, edit, read, send }
}

async function configureCup(edit: Awaited<ReturnType<typeof setup>>['edit']) {
  for (const revision of [1, 2, 3]) await edit(revision, { action: 'yield', units: revision + 1 })
  await edit(4, { action: 'packaging', packaging: [{ name: 'Cup', units: 1 }] })
}

test('OB-02C-P01/P02 exact measured version, no automatic clearance on edit, no side effects', async () => {
  const { store, edit, read, send } = await setup()
  expect(await read(review, owner)).toMatchObject({ state: 'pending', history: [] })
  const balances = () => Promise.all([store.inventory.read(), store.stock.read()])
  const before = await balances()
  await configureCup(edit)
  const fifth = { ...review, recipeRevision: 5 }
  const view = await read(fifth, owner)
  const action = command(view)
  await expect(send({ ...action, target: 'approved', packaging: 'none' }, owner)).rejects.toMatchObject({ statusCode: 400 })
  const [first, duplicate] = await Promise.all([send(action, owner), send(action, owner)])
  expect(duplicate).toEqual(first)
  expect(first).toMatchObject({ actor: owner.username, at: clock().toISOString(), recipeRevision: 5, decisionRevision: 1 })
  expect(await send(command(await read(fifth, owner)), owner)).toEqual(first)
  const withdraw = command(await read(fifth, owner), 'Change to reusable cups')
  await edit(5, { action: 'packaging', packaging: [] })
  await expect(send(withdraw, owner)).rejects.toMatchObject(conflict)
  await expect(read(fifth, owner)).rejects.toMatchObject(conflict)
  const latest = await read({ ...review, recipeRevision: 6 }, owner)
  expect(latest).toMatchObject({ state: 'stale', history: [first] })
  expect(await send(action, owner)).toEqual(first)
  expect(await send(command(latest), owner)).toMatchObject({ decisionRevision: 2, packaging: 'none' })
  expect(await balances()).toEqual(before)
  expect((await store.today()).count).toBe(0)
})

test('OB-02C-P02 rejects wrong mode, wrong product, unconfirmed and stale requests', async () => {
  const { store, read, send } = await setup()
  const { productId, revision } = await store.recipes.save({ productId: 'croissant', revision: 0, menuRevision: 0,
    operationId: randomUUID(), change: { action: 'create', ingredients: [{ name: 'Flour', grams: 12 }] } })
  const batch = await read({ ...review, productId, recipeRevision: revision }, owner)
  expect(batch.state).toBe('pending')
  await expect(send(command(batch), owner)).rejects.toThrow('made-to-order')
  await expect(read({ ...review, productId: 'another' }, owner)).rejects.toMatchObject({ statusCode: 400 })
  const action = command(await read(review, owner))
  await expect(send({ ...action, menuRevision: 1 }, owner)).rejects.toMatchObject(conflict)
  await expect(send({ ...action, installationId: randomUUID() }, owner)).rejects.toMatchObject(conflict)
  await expect(send({ ...action, confirmed: false } as unknown as SaleDecision, owner)).rejects.toMatchObject({ statusCode: 400 })
  expect((await read(review, owner)).history).toHaveLength(0)
})

test('OB-02C-P03/P04 revoked permission rolls back audit and retry, archive allows withdrawal', async () => {
  const { read, send, store } = await setup()
  const action = command(await read(review, owner))
  let checks = 0
  await expect(send(action, { ...owner, current: () => ++checks < 3 })).rejects.toMatchObject({ statusCode: 403 })
  expect(checks).toBe(3)
  expect((await read(review, owner)).history).toEqual([])
  await send(action, owner)
  await expect(send(action, { ...owner, username: 'second-owner' })).rejects.toMatchObject(conflict)
  const product = (await store.menu.read()).products.find(p => p.id === 'coffee')!
  await store.menu.save({ revision: 0, operationId: randomUUID(), product: { ...product, active: false } })
  const archived = await read({ ...review, menuRevision: 1 }, owner)
  expect(archived.state).toBe('stale')
  await expect(send(command(archived), owner)).rejects.toMatchObject(conflict)
  expect(await send(command(archived, 'Retired item'), owner)).toMatchObject({ target: 'revoked', decisionRevision: 2 })
})

test('OB-02C-P04 race approval, withdrawal and recipe edit without reviving an earlier decision', async () => {
  const { read, send, edit } = await setup()
  const action = command(await read(review, owner))
  const first = await send(action, owner)
  const view = await read(review, owner)
  const withdrawal = command(view, 'Recheck portions')
  const result = await Promise.allSettled([send(withdrawal, owner), send(command(view), owner),
    edit(1, { action: 'yield', units: 2 })])
  expect(result[2].status).toBe('fulfilled')
  const current = await read({ ...review, recipeRevision: 2 }, owner)
  expect(current.state).toBe('stale')
  expect(current.history.map(item => item.target)).toEqual(result[0].status === 'fulfilled' ? ['revoked', 'approved'] : ['approved'])
  expect(await send(action, owner)).toEqual(first)
  expect(await read({ ...review, recipeRevision: 2 }, owner)).toEqual(current)
})

async function withdrawBeforeClosing(work: string) {
  const store = await openStore(work, clock, true)
  const view = await store.recipes.readSaleRecipeApproval(review, owner)
  const request = command(view)
  const first = await store.recipes.setSaleRecipeApproval(request, owner)
  const second = command(await store.recipes.readSaleRecipeApproval(review, owner), 'Paper cup unavailable')
  const revoked = await store.recipes.setSaleRecipeApproval(second, owner)
  await store.close()
  return { request, first, second, revoked, view }
}

test('OB-02C-P04 restore a closed installation and retry a lost acknowledgement after withdrawal', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'recipe-clearance-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const work = join(dir, 'source')
  const backup = join(dir, 'restore')
  const { request, first, second, revoked, view } = await withdrawBeforeClosing(work)
  await cp(work, backup, { recursive: true })
  for (const path of [work, backup]) {
    const reopened = await openStore(path, clock)
    try {
      expect(await reopened.recipes.setSaleRecipeApproval(request, owner)).toEqual(first)
      expect(await reopened.recipes.setSaleRecipeApproval(second, owner)).toEqual(revoked)
      await expect(reopened.recipes.setSaleRecipeApproval({ ...second, target: 'revoked', reason: 'Different' }, owner))
        .rejects.toMatchObject(conflict)
      expect(await reopened.recipes.readSaleRecipeApproval(review, owner)).toMatchObject({
        state: 'revoked', installationId: view.installationId, history: [revoked, first],
      })
    } finally { await reopened.close() }
  }
}, 90000)

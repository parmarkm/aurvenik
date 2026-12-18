import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import { findMaterial, materialByCode } from '../../shared/materialCatalog'
import { openStore } from './index'

const clock = () => new Date('2026-12-18T09:00:00Z')
const chef = 'baker'
const gtin = '4006381333931'
const conflict = { statusCode: 409 }
const invalid = { statusCode: 400 }
const profile = (code: string, version = 0) => ({ operationId: randomUUID(), code, version })

async function setup(path?: string) {
  const store = await openStore(path, clock)
  if (!path) onTestFinished(() => store.close())
  return store
}

test('profile changes preserve starter identity, are atomic under contention, and replay the original settings', async () => {
  const { materialCatalog: book, inventory, activity } = await setup()
  const item = materialByCode(await book.read(), 'ING-0001')!
  const before = await inventory.read()
  const edit = { ...profile(item.code), gtin, hsn: '11010000', reorderLevel: 500 }
  const [saved, retry] = await Promise.all([book.update(edit, chef), book.update(edit, chef)])
  expect(saved).toEqual({ ...item, gtin, hsn: '11010000', reorderLevel: 500, version: 1 })
  expect(retry).toEqual(saved)
  const nop = { ...edit, ...profile(item.code, 1) }
  expect(await book.update(nop, chef)).toEqual(saved)
  expect((await activity.read({ search: item.code })).events).toHaveLength(1)
  await expect(book.update({ ...edit, reorderLevel: 300 }, chef)).rejects.toMatchObject(conflict)
  await expect(book.update(edit, 'owner')).rejects.toMatchObject(conflict)
  await expect(book.update(profile(item.code), chef)).rejects.toMatchObject(conflict)
  const cleared = await book.update(profile(item.code, 1), chef)
  expect(cleared).toEqual({ ...item, version: 2 })
  expect(await book.update(edit, chef)).toEqual(saved)
  expect(await book.update(nop, chef)).toEqual(saved)
  expect(materialByCode(await book.read(), gtin)).toBeUndefined()
  expect(await inventory.read()).toEqual(before)
})

test('settings cannot rename stock, overlap any GTIN or record a stale concurrent edit', async () => {
  const { materialCatalog: book } = await setup()
  const custom = await book.add({
    operationId: randomUUID(), kind: 'ingredient', name: 'Mulberry filling M', category: 'Fillings', gtin,
  }, chef)
  await expect(book.update({ ...profile('PKG-0001'), gtin: '0' + gtin }, chef)).rejects.toMatchObject(conflict)
  await expect(book.update(profile('MISSING-001'), chef)).rejects.toMatchObject(invalid)
  await expect(book.update({ ...profile(custom.code), ...{ name: 'Different' } }, chef)).rejects.toMatchObject(invalid)
  const results = await Promise.allSettled([200, 300].map(reorderLevel =>
    book.update({ ...profile(custom.code), reorderLevel }, chef)))
  expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
  expect(results.filter(result => result.status === 'rejected')).toMatchObject([{ reason: conflict }])
  const restored = await book.update({ ...profile('PKG-0001'), gtin }, chef)
  expect(materialByCode(await book.read(), gtin)).toEqual(restored)
})

test('a pre-existing material keeps its code, stock and settings after reopening', async () => {
  const path = await mkdtemp(join(tmpdir(), 'material-catalog-'))
  onTestFinished(() => rm(path, { recursive: true, force: true, maxRetries: 2 }))
  const first = await setup(path)
  const name = 'Small box local print'
  const receipt = { operationId: randomUUID(), name, kind: 'packaging' as const, quantity: 5 }
  const draft = await (async () => {
    try {
      await first.materials.receive(receipt, chef)
      const item = findMaterial(await first.materialCatalog.read(), receipt.kind, name)!
      expect(item.source).toBe('existing')
      const draft = { ...profile(item.code), gtin, reorderLevel: 20, leadDays: 0, safetyDays: 1, coverDays: 4 }
      await first.materialCatalog.update(draft, chef)
      return draft
    } finally { await first.close() }
  })()
  const next = await setup(path)
  onTestFinished(() => next.close())
  const item = materialByCode(await next.materialCatalog.read(), gtin)
  expect(item).toMatchObject({ name, code: draft.code, reorderLevel: 20, leadDays: 0, safetyDays: 1, coverDays: 4, version: 1 })
  expect(await next.materialCatalog.update(draft, chef)).toEqual(item)
  expect((await next.inventory.read()).balances).toMatchObject([{ name, onHand: 5 }])
}, 45_000)

test('direct receipts and recipes reject unexpanded codes before creating ghost balances', async () => {
  const { materialCatalog: book, materials, recipes } = await setup()
  await book.update({ ...profile('ING-0001'), gtin }, chef)
  for (const name of ['ING-0001', 'pkg-0001', gtin, '0' + gtin]) {
    const receipt = { operationId: randomUUID(), kind: 'ingredient' as const, name, quantity: 50 }
    await expect(materials.receive(receipt, chef)).rejects.toMatchObject(invalid)
    await expect(recipes.save({
      operationId: randomUUID(), productId: 'muffin', revision: 0, menuRevision: 0,
      change: { action: 'create', ingredients: [{ name, grams: 50 }] },
    })).rejects.toMatchObject(invalid)
  }
  await expect(recipes.save({
    operationId: randomUUID(), productId: 'bread', revision: 1, menuRevision: 0,
    change: { action: 'packaging', packaging: [{ name: 'PKG-0001', units: 1 }] },
  })).rejects.toMatchObject(invalid)
  expect(await materials.totals()).toEqual([])
  expect((await recipes.list()).find(recipe => recipe.productId === 'bread')?.revision).toBe(1)
})

test('purchase planning can change independently, replay or clear without adding inventory', async () => {
  const { materialCatalog: book, materialBook, inventory } = await setup()
  const settings = { leadDays: 0, shelfLifeDays: 3, safetyDays: 0, coverDays: 2 }
  const create = {
    operationId: randomUUID(), kind: 'ingredient' as const, name: 'Fresh cultured cream', category: 'Dairy', ...settings,
  }
  const item = await book.add(create, chef)
  expect(item).toMatchObject(settings)
  expect(await book.add(create, chef)).toEqual(item)
  await expect(book.add({ ...create, leadDays: 1 }, chef)).rejects.toMatchObject(conflict)
  const update = { ...profile(item.code), ...settings, shelfLifeDays: 2 }
  const changed = await book.update(update, chef)
  expect(changed).toEqual({ ...item, version: 1, shelfLifeDays: 2 })
  expect(await book.update({ ...update, ...profile(item.code, 1) }, chef)).toEqual(changed)
  await expect(book.update({ ...update, safetyDays: 2 }, chef)).rejects.toMatchObject(conflict)
  await expect(book.update({ ...profile(item.code), safetyDays: 2 }, chef)).rejects.toMatchObject(conflict)
  const removed = await book.update(profile(item.code, 1), chef)
  for (const key of Object.keys(settings)) expect(removed).not.toHaveProperty(key)
  expect(await book.update(update, chef)).toEqual(changed)
  expect(materialByCode((await materialBook()).items, item.code)).toEqual({ ...removed, version: 2 })
  expect((await inventory.read()).movements).toHaveLength(0)
})

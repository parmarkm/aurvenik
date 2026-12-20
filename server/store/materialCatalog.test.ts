import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test } from 'vitest'
import { findMaterial, materialByCode, type NewMaterial } from '../../shared/materialCatalog'
import { createBatches } from './batchRows'
import { createSupply } from './supplyRows'
import { createInventory, readInventory } from './inventory'
import { createMaterialCatalog, createMaterialProfiles, materialCatalogStore } from './materialCatalog'
import { createMaterials, materialsStore } from './materials'
import { createMenu } from './products'
import { createRecipes } from './recipes'

const clock = () => new Date('2026-12-18T01:15:00Z')
const stock = (name: string): NewMaterial => ({ operationId: randomUUID(), name, category: 'Mixes', kind: 'ingredient' })
const conflict = { statusCode: 409 }

async function setup() {
  const client = new PGlite()
  onTestFinished(() => client.close())
  const db = drizzle(client)
  await createMenu(db)
  await createRecipes(db)
  await db.execute(createBatches)
  await db.execute(createMaterials)
  await db.execute(createInventory)
  await db.execute(createSupply)
  await db.execute(createMaterialCatalog)
  await db.execute(createMaterialProfiles)
  return { db, ...materialCatalogStore(db, clock) }
}

test('concurrent adds create one SKU, no inventory and only replay for the same intent and operator', async () => {
  const { db, add, read } = await setup()
  const draft = { ...stock('Sophie’s mix'), reorderLevel: 0 }
  const before = await readInventory(db, clock())
  const [a, replay] = await Promise.all([add(draft, 'chef'), add(draft, 'chef')])
  expect(a).toEqual({ source: 'custom', name: draft.name, category: 'Mixes', kind: draft.kind, reorderLevel: 0, code: 'MAT-0001' })
  expect(replay).toEqual(a)
  await expect(add(draft, 'owner')).rejects.toMatchObject(conflict)
  await expect(add({ ...draft, reorderLevel: 10 }, 'chef')).rejects.toMatchObject(conflict)
  await expect(add({ ...draft, name: '' }, 'chef')).rejects.toMatchObject({ statusCode: 400 })
  await expect(add(stock('SOPHIE’S   mix'), 'chef')).rejects.toMatchObject(conflict)
  const next = await add(stock('Second mix'), 'chef')
  expect(next.code).toBe('MAT-0002')
  expect(await add(draft, 'chef')).toEqual(a)
  expect((await read()).filter(item => item.source === 'custom')).toEqual([a, next])
  expect(await readInventory(db, clock())).toEqual(before)
})

test('a code, alternate GTIN representation and normalized names cannot silently redirect stock', async () => {
  const { add, read } = await setup()
  const draft = { ...stock('First mix'), code: 'sp-01', gtin: '4006381333931', hsn: '19012000' }
  const saved = await add(draft, 'chef')
  const other = stock('Second mix')
  expect(saved).toMatchObject({ code: 'SP-01', gtin: draft.gtin, hsn: draft.hsn })
  for (const input of [
    stock('Ｗheat FLOUR'), stock('ING-0001'), stock('SP-01'), stock('04006381333931'),
    { ...other, code: 'SP-01' }, { ...other, code: 'pkG-0001' }, { ...other, code: 'flour' },
    { ...other, code: draft.gtin }, { ...other, gtin: '04006381333931' },
  ]) {
    await expect(add(input, 'chef')).rejects.toMatchObject(conflict)
  }
  expect(materialByCode(await read(), 'sp-01')).toEqual(saved)
})

async function oldRecords(db: Awaited<ReturnType<typeof setup>>['db']) {
  await db.execute(sql`
    INSERT INTO counter_recipe_history (operation_id, fingerprint, product_id, revision, ingredients, packaging)
    VALUES ('old', '', 'old', 1, '[{"name":"Malt mix A","grams":1}]', '[{"name":"Custom wrap","units":2}]')
  `)
  await db.execute(sql`
    INSERT INTO counter_batch_plans(operation_id, fingerprint, snapshot)
    VALUES ('archive', '', '{"ingredients":[{"name":"Old batch mix"}],"packaging":[{"name":"Old wrap"}]}')
  `)
  await db.execute(sql`
    INSERT INTO production_inventory_entries(id, actor, fingerprint, effect)
    VALUES ('use', 'chef', '', '{"movements":[{"kind":"ingredient","name":"Inventory mix","quantity":-5,"type":"use","at":"2026-12-17T09:00:00Z","actor":"chef"}]}')
  `)
  const materials = materialsStore(db, clock)
  for (const name of ['Ｗheat FLOUR', 'MALT   MIX A', 'Older supplier mix']) {
    await materials.receive({ name, kind: 'ingredient', quantity: 5, operationId: randomUUID() }, 'chef')
  }
}

test('recipe, batch, stock and receipt names resolve to stable codes without copying balances or mutating history', async () => {
  const { db, read, add } = await setup()
  await oldRecords(db)
  const before = await readInventory(db, clock())
  const items = await read()
  expect(findMaterial(items, 'ingredient', 'Wheat flour')).toMatchObject({ code: 'ING-0001', source: 'starter' })
  const legacy = items.filter(item => item.source === 'existing')
  expect(legacy).toHaveLength(6)
  expect(new Set(legacy.map(item => item.code)).size).toBe(6)
  const originally = findMaterial(legacy, 'ingredient', 'Malt mix A')
  expect(originally?.code).toMatch(/^LEG-/)
  await expect(add(stock('Malt mix A'), 'chef')).rejects.toMatchObject(conflict)
  await expect(add({ ...stock('Other mix'), code: originally!.code }, 'chef')).rejects.toMatchObject(conflict)
  const packaging = await add({ ...stock('Malt mix A'), kind: 'packaging' }, 'chef')
  await db.execute(createMaterialCatalog)
  const refreshed = await read()
  expect(findMaterial(refreshed, 'ingredient', 'Malt mix A')).toEqual(originally)
  expect(findMaterial(refreshed, 'packaging', 'Malt mix A')).toEqual(packaging)
  expect(await readInventory(db, clock())).toEqual(before)
})

import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test } from 'vitest'
import { blankStage, fromLegacy } from '../../../shared/formula'
import { referenceFixture } from '../../../tests/referenceFixture'
import { baker, owner, referenceInput, reviewer, setupStudio, studioClock, studioFormula, studioInput } from '../../../tests/studioFixture'
import { installActivity } from '../activity'
import { openStore } from '../index'
import { studioStore } from './index'

const data = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const media = {
  action: 'attachEvidence', data, type: 'image/png', caption: 'Mix target', crop: 'square90', source: 'Camera',
} as const

async function interrupt(dir: string, siteId: string) {
  const client = new PGlite(dir)
  try {
    const db = drizzle(client)
    await installActivity(db, studioClock)
    const studio = studioStore(db, studioClock)
    const fixture = referenceFixture()
    const file = Buffer.from(JSON.stringify(fixture))
    const input = referenceInput(siteId, await studio.preview(file, siteId, owner))
    await client.exec('ALTER TABLE operator_activity ADD CONSTRAINT reject_event CHECK (false) NOT VALID')
    await expect(studio.save(input, owner)).rejects.toThrow()
    await expect(studio.file(fixture.source.sha256, owner)).rejects.toMatchObject({ statusCode: 403 })
    expect((await studio.read(siteId, owner)).revision).toBe(0)
    await client.exec('ALTER TABLE operator_activity DROP CONSTRAINT reject_event')
    return { input, receipt: await studio.save(input, owner) }
  } finally { await client.close() }
}

test('RCP-06,18 an interrupted audit rolls back bytes and catalogue, retry survives restart', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'studio-guide-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const initial = await openStore(dir, studioClock)
  const { siteId } = await setupStudio(initial)
  await initial.close()
  const { input, receipt } = await interrupt(dir, siteId)
  const store = await openStore(dir, studioClock)
  onTestFinished(() => store.close())
  expect(await store.studio.save(input, owner)).toEqual(receipt)
  const source = await store.studio.reference(receipt.id, owner)
  expect((await store.studio.file(source.pdf, owner)).data).toEqual(referenceFixture().reference.pdf.base64)
  expect((await store.activity.read({ search: receipt.operationId })).events).toHaveLength(1)
}, 90_000)

test('RCP-04 checked original and private derivative share one operation and current authority', async () => {
  const store = await openStore(undefined, studioClock)
  onTestFinished(() => store.close())
  const { studio, siteId, cafeId, assign } = await setupStudio(store)
  const input = studioInput(siteId, 0, media)
  await expect(studio.save(studioInput(siteId, 0, { ...media, data: 'broken' }), baker)).rejects.toThrow()
  await expect(studio.save({ ...input, siteId: cafeId }, baker)).rejects.toMatchObject({ statusCode: 403 })
  const [receipt, same] = await Promise.all([studio.save(input, baker), studio.save(input, baker)])
  expect(receipt).toEqual(same)
  const book = await studio.read(siteId, owner)
  expect(book.evidence).toMatchObject([{ crop: 'square90', source: 'Camera', caption: 'Mix target', actor: baker.username }])
  expect(JSON.stringify(book)).not.toContain(data)
  const [saved] = book.evidence
  expect((await studio.file(saved.originalId, baker)).data).toBe(data)
  expect((await studio.file(receipt.id, baker)).type).toBe('image/jpeg')
  await assign(false, 2)
  await expect(studio.file(receipt.id, baker)).rejects.toMatchObject({ statusCode: 403 })
  await expect(studio.save(input, baker)).rejects.toMatchObject({ statusCode: 403 })
  await expect(studio.file(saved.originalId, baker)).rejects.toMatchObject({ statusCode: 403 })
  expect((await studio.read(siteId, owner)).revision).toBe(1)
})

test('RCP-01,03 a reviewed legacy copy and ordered programme preserve immutable drafts and counter data', async () => {
  const store = await openStore(undefined, studioClock)
  onTestFinished(() => store.close())
  const { studio, siteId } = await setupStudio(store)
  const recipes = await store.recipes.list()
  const recipe = recipes[0]
  const source = { legacyId: recipe.productId, legacyRevision: recipe.revision }
  const formula = fromLegacy(recipe, 'COPY1', 'Test copy')
  const edit = { action: 'saveDraft', formula, expected: 0, reason: 'Copy as draft', ...source } as const
  const save = (legacyRevision: number) => studio.save(studioInput(siteId, 0, { ...edit, legacyRevision }), baker)
  await expect(save(32)).rejects.toMatchObject({ statusCode: 409 })
  await save(recipe.revision)
  const stages = [185, 170].map((temperature, i) => ({ ...blankStage('part' + i), temperature }))
  formula.programme = { ...formula.programme, oven: 'Oven', proofer: 'Proof', proof: 'Rest', stages }
  const command = studioInput(siteId, 1, { ...edit, expected: 1, action: 'saveProgramme' })
  await studio.save(command, baker)
  await expect(studio.save({ ...command, operationId: randomUUID() }, reviewer)).rejects.toMatchObject({ statusCode: 409 })
  const { drafts, trials } = await studio.read(siteId, baker)
  expect(drafts[0].formula.programme.stages).toEqual([])
  expect(drafts[1]).toMatchObject({ ...source, revision: 2, formula: { programme: { stages } } })
  expect(trials.runs).toEqual([])
  expect(await store.recipes.list()).toEqual(recipes)
})

test('RCP-07 concurrent starts allocate two versions, same request retries reuse a single batch', async () => {
  const store = await openStore(undefined, studioClock)
  onTestFinished(() => store.close())
  const { studio, siteId } = await setupStudio(store)
  const formula = studioFormula()
  const draft = studioInput(siteId, 0, { action: 'saveDraft', formula, expected: 0, reason: 'Practice' })
  const { id: draftId } = await studio.save(draft, baker)
  const command = studioInput(siteId, 1, {
    action: 'startTrial', stage: 'T01', load: 'Control', change: '', branch: 'A', draftId, draftRevision: 1,
  })
  const again = { ...command, operationId: randomUUID() }
  const [first, same] = await Promise.all([studio.save(command, baker), studio.save(command, baker), studio.save(again, baker)])
  expect(first).toEqual(same)
  const book = await studio.read(siteId, baker)
  const { runs } = book.trials
  expect(runs.map(r => r.version)).toEqual(['V001', 'V002'])
  expect(new Set(runs.map(r => r.batchId)).size).toBe(2)
  expect(runs[0].specHash).toBe(runs[1].specHash)
  expect((await store.supply.read(owner)).entries).toEqual([])
})

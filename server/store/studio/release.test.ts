import { expectUncleared } from '../../../tests/recipe-clearance-fixture'
import { randomUUID } from 'node:crypto'
import { cp, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { referenceFixture } from '../../../tests/referenceFixture'
import { installActivity } from '../activity'
import { studioStore } from './index'
import { expect, onTestFinished, test } from 'vitest'
import { baker, owner, reviewer, setupStudio, studioClock, studioFormula, studioInput } from '../../../tests/studioFixture'
import { openStore } from '../index'
import { operator, confirmed, type Operator } from '../../../tests/releaseFixture'

async function prepare(op: Operator, method?: string, attachmentId?: string) {
  const formula = studioFormula()
  if (method) formula.steps[0].photos.push(method)
  const draftId = await op.save(baker, { action: 'saveDraft', formula, expected: 0, reason: 'Practice' })
  const selected = await confirmed(op, draftId, 'T01')
  const full = await confirmed(op, draftId, 'T06')
  const independent = await confirmed(op, draftId, 'T07')
  const reviewId = await op.save(reviewer, {
    action: 'prepareSop', selectedId: selected.runId, supportingIds: [full.runId, independent.runId],
    approvedPhotos: selected.photos, source: attachmentId ? 'attachment' : 'tested', attachmentId,
    notes: 'Matched with all three runs', productionRevision: 0, reviewRevision: 0,
  })
  const { snapshot } = (await op.read()).trials.reviews[0]
  return { snapshot, reviewId }
}

async function approve(dir: string) {
  const store = await openStore(dir, studioClock)
  try {
    const { studio, siteId } = await setupStudio(store)
    const op = operator(studio, siteId)
    const prepared = await prepare(op)
    await op.save(reviewer, { action: 'signReview', revision: 1, ...prepared })
    const action = { ...prepared, revision: 2, productionRevision: 0 }
    const { revision } = await op.read()
    const input = studioInput(siteId, revision, { action: 'promoteTrial', ...action })
    await expect(studio.save(input, reviewer)).rejects.toMatchObject({ statusCode: 403 })
    const [first, repeat] = await Promise.all([studio.save(input, owner), studio.save(input, owner)])
    expect(first).toEqual(repeat)
    await expect(studio.save({ ...input, operationId: randomUUID() }, owner)).rejects.toMatchObject({ statusCode: 409 })
    const { trials } = await op.read()
    expect(first).toMatchObject({
      productionId: input.operationId, productionRevision: 1, sopId: trials.releases[0].sopId, selectedVersionId: trials.runs[0].id,
    })
    expect(trials.releases).toMatchObject([{ version: 'P001', review: { selectedId: trials.runs[0].id } }])
    expect((await store.activity.read({ search: input.operationId })).events).toHaveLength(1)
    await expectUncleared(store, first.productionId!)
    expect((await store.supply.read(owner)).entries).toEqual([])
    return { input, first, trials }
  } finally { await store.close() }
}

test('RCP-12–16,19 exactly one kitchen release and all nine private views survive an isolated restore', async () => {
  const root = await mkdtemp(join(tmpdir(), 'studio-sop-'))
  onTestFinished(() => rm(root, { recursive: true, force: true }))
  const source = join(root, 'practice')
  const { input, first, trials } = await approve(source)
  const restored = join(root, 'recovery')
  await cp(source, restored, { recursive: true })
  const store = await openStore(restored, studioClock)
  onTestFinished(() => store.close())
  expect(await store.studio.save(input, owner)).toEqual(first)
  const { siteId } = input
  const book = await store.studio.read(siteId, baker)
  expect(book.trials).toEqual(trials)
  expect(book.evidence).toHaveLength(9)
  for (const image of book.evidence) expect((await store.studio.file(image.id, baker)).type).toBe('image/jpeg')
  await store.studio.save(studioInput(siteId, book.revision, {
    action: 'withdrawSop', releaseId: first.id, reason: 'Practice withdrawal',
  }), owner)
  const { releases } = (await store.studio.read(siteId, owner)).trials
  expect(releases[0].withdrawal).toMatchObject({ operator: owner.username })
  expect(releases[0].review).toEqual(trials.releases[0].review)
}, 90_000)

async function pending(dir: string) {
  const store = await openStore(dir, studioClock)
  try {
    const { studio, siteId } = await setupStudio(store)
    const op = operator(studio, siteId)
    const fixture = referenceFixture()
    const common = { action: 'attachEvidence', source: 'Synthetic', caption: 'Guide' } as const
    const method = await op.save(baker, {
      ...common, type: 'image/jpeg', data: fixture.products[0].images.cover.base64,
    })
    const attachment = await op.save(baker, { ...common, type: 'application/pdf', data: fixture.reference.pdf.base64 })
    const review = await prepare(op, method, attachment)
    const { revision, evidence } = await op.read()
    return { review, siteId, revision, evidence }
  } finally { await store.close() }
}

async function missing(client: PGlite, hash: string, submit: () => Promise<unknown>) {
  const move = (from: string, to: string) => client.query('UPDATE studio_assets SET id = $1 WHERE id = $2', [to, from])
  await move(hash, 'missing')
  await expect(submit()).rejects.toThrow(/Restore/)
  await move('missing', hash)
}

async function damagedView(client: PGlite, id: string, submit: () => Promise<unknown>) {
  const query = `SELECT id, data FROM studio_assets WHERE id = (
    SELECT effect::jsonb->>'displayId' FROM studio_events WHERE operation_id = $1
  )`
  const { rows } = await client.query<{ id: string; data: string }>(query, [id])
  const replace = (data: string) => client.query('UPDATE studio_assets SET data = $1 WHERE id = $2', [data, rows[0].id])
  await replace('YmFk')
  await expect(submit()).rejects.toThrow(/Restore/)
  await replace(rows[0].data)
}

test('RCP-13,14 partial restore cannot sign or release a missing original, SOP PDF or corrupt derivative', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'studio-incomplete-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const { siteId, review, revision, evidence } = await pending(dir)
  const client = new PGlite(dir)
  onTestFinished(() => client.close())
  const db = drizzle(client)
  await installActivity(db, studioClock)
  const studio = studioStore(db, studioClock)
  const sign = studioInput(siteId, revision, { action: 'signReview', ...review, revision: 1 })
  const attest = () => studio.save(sign, reviewer)
  await missing(client, evidence[0].originalId, attest)
  await damagedView(client, evidence[2].id, attest)
  await attest()
  const input = studioInput(siteId, revision + 1, { action: 'promoteTrial', ...review, revision: 2, productionRevision: 0 })
  const promote = () => studio.save(input, owner)
  await missing(client, evidence[1].originalId, promote)
  await missing(client, evidence[2].originalId, promote)
  await damagedView(client, evidence[0].id, promote)
  expect((await studio.read(siteId, owner)).trials.releases).toEqual([])
  expect((await promote()).revision).toBe(revision + 2)
}, 90_000)

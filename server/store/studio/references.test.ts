import { expectUncleared } from '../../../tests/recipe-clearance-fixture'
import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { StudioService } from '../../ports/studio'
import { StudioError, type StudioPreview } from '../../../shared/studio'
import { referenceFixture } from '../../../tests/referenceFixture'
import { baker, owner, referenceInput, reviewer, setupStudio, studioClock, studioFormula, studioInput } from '../../../tests/studioFixture'
import { openStore } from '../index'

const bytes = (full = false) => Buffer.from(JSON.stringify(referenceFixture(full)))
const failed = (statusCode: number) => ({ statusCode })

async function practice(clock = studioClock) {
  const store = await openStore(undefined, clock)
  onTestFinished(() => store.close())
  return { store, ...await setupStudio(store) }
}

test('RCP-05 discarded or expired previews and corrupt uploads leave no records', async () => {
  const now = studioClock()
  const { studio, siteId, cafeId } = await practice(() => new Date(now))
  await expect(studio.preview(bytes(), cafeId, owner)).rejects.toMatchObject(failed(403))
  await expect(studio.preview(Buffer.from('{"a":0,"a":1}'), siteId, owner)).rejects.toBeInstanceOf(StudioError)
  const first = await studio.preview(bytes(), siteId, owner)
  expect(first).toMatchObject({ revision: 0, counts: { variants: 1 }, variants: [{ status: 'new' }] })
  await expect(studio.cancel(first.token, reviewer)).rejects.toMatchObject(failed(403))
  await studio.cancel(first.token, owner)
  await expect(studio.save(referenceInput(siteId, first), owner)).rejects.toMatchObject(failed(410))
  const second = await studio.preview(bytes(), siteId, owner)
  now.setTime(Date.parse(second.expiresAt))
  await expect(studio.save(referenceInput(siteId, second), owner)).rejects.toMatchObject(failed(410))
  expect(await studio.read(siteId, owner)).toMatchObject({ revision: 0, references: [], drafts: [] })
})

async function refusals(studio: StudioService, siteId: string, preview: StudioPreview) {
  const input = referenceInput(siteId, preview)
  await expect(studio.save(input, baker)).rejects.toMatchObject(failed(403))
  await expect(studio.save(input, reviewer)).rejects.toMatchObject(failed(403))
  const wrong = { ...preview, digest: '0'.repeat(64) }
  await expect(studio.save(referenceInput(siteId, wrong), owner)).rejects.toMatchObject(failed(409))
  const unknown = referenceInput(siteId, preview, { M01: 'UNKNOWN' })
  await expect(studio.save(unknown, owner)).rejects.toMatchObject(failed(400))
}

test('RCP-06,20 actor, mappings, exact token, one audit and a private pinned source', async () => {
  const { store, studio, siteId, assign } = await practice()
  const preview = await studio.preview(bytes(), siteId, owner)
  await refusals(studio, siteId, preview)
  const input = referenceInput(siteId, preview, { M01: 'ING-0001' })
  const [receipt, same] = await Promise.all([studio.save(input, owner), studio.save(input, owner)])
  await expectUncleared(store, receipt.id)
  expect(same).toEqual(receipt)
  const guide = await studio.reference(receipt.id, baker)
  expect(guide.pages.find(row => row.page === 41)?.pdfPage).toBe(34)
  expect(guide.guides[0].worksheets[0].grids[0].rows[0]).toMatchObject([{ target: 0 }, { field: 'cream_001' }])
  const data = referenceFixture().reference.pdf.base64
  expect(await studio.file(guide.pdf, baker)).toEqual({ type: 'application/pdf', data })
  const book = await studio.read(siteId, baker)
  expect(book.references).toMatchObject([{ mappings: { M01: 'ING-0001' } }])
  expect(JSON.stringify(book)).not.toContain(data)
  const audit = await store.activity.read({ search: input.operationId })
  expect(audit.events).toMatchObject([{ actor: owner.username }])
  expect(JSON.stringify(audit)).not.toMatch(/NAF01V5|ING-0001|Practice flour/)
  await assign(false, 2)
  await expect(studio.file(guide.pdf, baker)).rejects.toMatchObject(failed(403))
  await expect(studio.reference(receipt.id, baker)).rejects.toMatchObject(failed(403))
})

async function pinnedTrial(studio: StudioService, siteId: string, referenceId: string) {
  const draft = studioInput(siteId, 1, {
    action: 'saveDraft', formula: studioFormula('NAF01V5'), expected: 0, reason: 'Adapt guide', referenceId,
  })
  const { id: draftId } = await studio.save(draft, baker)
  const { id: runId } = await studio.save(studioInput(siteId, 2, {
    action: 'startTrial', draftId, draftRevision: 1, stage: 'T01', load: 'Control', branch: 'A', change: '',
  }), baker)
  const worksheet = { page: 41, instance: 'cream', fields: { cream_001: '0' } }
  await studio.save(studioInput(siteId, 3, {
    action: 'recordObservation', runId, revision: 1,
    observation: { section: 'process', result: 'Recorded', actual: 'First check', worksheet },
  }), baker)
}

test('RCP-18 richer same-master upload preserves sample map, worksheet and reviewed draft', async () => {
  const { studio, siteId } = await practice()
  const preview = (full = false) => studio.preview(bytes(full), siteId, owner)
  const commit = (item: StudioPreview) => studio.save(referenceInput(siteId, item), owner)
  const sample = await commit(await preview())
  const stale = await preview(true)
  await pinnedTrial(studio, siteId, sample.id)
  await expect(commit(stale)).rejects.toMatchObject(failed(409))
  const full = await preview(true)
  expect(full.variants).toMatchObject([{ status: 'matched' }])
  const receipt = await commit(full)
  expect((await commit(await preview(true))).id).toBe(receipt.id)
  const book = await studio.read(siteId, owner)
  expect(book.references).toHaveLength(2)
  expect(book.drafts).toMatchObject([{ reason: 'Adapt guide', referenceId: sample.id }])
  const [run] = book.trials.runs
  expect(run.observations[0].worksheet?.fields).toEqual({ cream_001: '0' })
  const page = async (id: string) => (await studio.reference(id, owner)).pages.find(p => p.page === 41)
  expect((await page(run.referenceId!))?.pdfPage).toBe(34)
  expect((await page(receipt.id))?.pdfPage).toBe(41)
  expect((await studio.file((await studio.reference(receipt.id, owner)).pdf, owner)).type).toBe('application/pdf')
})

test('RCP-06 conflicting formula and altered receipt replay are rejected', async () => {
  const { studio, siteId } = await practice()
  const original = referenceInput(siteId, await studio.preview(bytes(), siteId, owner))
  await studio.save(original, owner)
  const bad = referenceFixture()
  bad.products[0].variants[0].targetUnitG = 400
  const conflict = await studio.preview(Buffer.from(JSON.stringify(bad)), siteId, owner)
  expect(conflict.variants).toMatchObject([{ status: 'conflict', differences: expect.arrayContaining(['targetUnitMg']) }])
  await expect(studio.save(referenceInput(siteId, conflict), owner)).rejects.toMatchObject(failed(409))
  await expect(studio.save({ ...original, revision: 1 }, owner)).rejects.toMatchObject(failed(409))
  await expect(studio.save(original, reviewer)).rejects.toMatchObject(failed(409))
  await expect(studio.save({ ...original, siteId: randomUUID() }, owner)).rejects.toMatchObject(failed(403))
  expect((await studio.read(siteId, owner)).revision).toEqual(1)
})

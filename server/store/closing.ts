import { isDeepStrictEqual } from 'node:util'
import { eq, sql } from 'drizzle-orm'
import { jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import {
  ClosingError, defaultClosingSettings, type ClosingInput, type ClosingPreview, type ClosingRecord, type ClosingSettings, type ClosingView,
} from '../../shared/closing'
import { reportShortages } from './reportShortages'
import { listShortages } from './shortages'
import { archiveClose, earlierCloses } from './closingHistory'
import { changedSales, previewClose, reviewClose, type ReadSales } from './closingReview'
import { tradingWindow } from './tradingDay'

const config = pgTable('closing_settings', {
  id: text().primaryKey(), value: jsonb().$type<ClosingSettings>().notNull(),
})
const closes = pgTable('night_closes', {
  day: text().primaryKey(), record: jsonb().$type<ClosingRecord>().notNull(),
})
export const createClosing = sql`
  CREATE TABLE IF NOT EXISTS closing_settings (id text PRIMARY KEY, value jsonb NOT NULL)
`
export const createClosingRecords = sql`
  CREATE TABLE IF NOT EXISTS night_closes (day text PRIMARY KEY, record jsonb NOT NULL);
`

type Read = Pick<PgliteDatabase, 'select'>
type Write = Pick<PgliteDatabase, 'select' | 'insert' | 'update'>

export async function readClosingSettings(tx: Read) {
  const [row] = await tx.select().from(config).where(eq(config.id, 'store'))
  return row?.value ?? defaultClosingSettings
}

export async function requiresClosingAccess(tx: Read, username: string) {
  if ((await readClosingSettings(tx)).secondSigner === username) return true
  const [pending] = await tx.select({ day: closes.day }).from(closes)
    .where(sql`${closes.record}->'preview'->>'secondSigner' = ${username} AND ${closes.record}->>'signature' IS NULL`)
    .limit(1)
  return Boolean(pending)
}

async function readRecord(tx: Read, day: string) {
  const [row] = await tx.select().from(closes).where(eq(closes.day, day))
  return row?.record
}

async function review(tx: Read, settings: ClosingSettings, sales: ReadSales, record: ClosingRecord) {
  const history = await earlierCloses(tx, record.input.day)
  return { settings, record, history, preview: record.preview, ...await reviewClose(tx, record, settings, sales) }
}

function validateClose(input: ClosingInput, preview: ClosingPreview, actor: string) {
  if (input.version !== preview.version) throw new ClosingError('Stock, sales or settings changed. Refresh and recount before submitting.', 409)
  if (!preview.secondSigner || preview.secondSigner === actor || actor === 'local-demo') {
    throw new ClosingError('Set a designated second signer and submit from a separate staff account.', 409)
  }
  if (Object.keys(input.counts).length !== preview.stock.length || preview.stock.some(row => !input.counts[row.batch])) {
    throw new ClosingError('Enter both physical counts for every listed batch.', 400)
  }
}

function replayClose(prior: ClosingRecord, input: ClosingInput, actor: string) {
  if (prior.submittedBy !== actor || !isDeepStrictEqual(prior.input, input)) {
    throw new ClosingError('This submission ID was used for a different count.', 409)
  }
  return prior
}

function outdated() {
  return new ClosingError('The submitted close changed. Refresh and review the latest count.', 409)
}

async function firstSubmission(tx: Write, input: ClosingInput, actor: string, now: Date, sales: ReadSales) {
  if (input.replaces) throw outdated()
  const settings = await readClosingSettings(tx)
  const window = [false, true].map(previous => tradingWindow(now, settings.cutoff, previous)).find(day => day.day === input.day)
  if (!window) throw new ClosingError('Choose the current or previous trading day.', 400)
  const preview = await previewClose(tx, window, settings, await sales(tx, window))
  validateClose(input, preview, actor)
  const record = { input, preview, submittedBy: actor, submittedAt: now.toISOString() }
  await tx.insert(closes).values({ day: input.day, record })
  await reportShortages(tx, record)
  return record
}

async function resubmit(tx: Write, prior: ClosingRecord, input: ClosingInput, actor: string, now: Date, sales: ReadSales) {
  const history = await earlierCloses(tx, input.day)
  const replay = [prior, ...history].find(row => row.input.id === input.id)
  if (replay) return replayClose(replay, input, actor)
  if (input.replaces !== prior.input.id) throw outdated()
  const { recount, lateSales } = await reviewClose(tx, prior, await readClosingSettings(tx), sales)
  if (!recount) throw new ClosingError('No sales have changed since the last count.', 409)
  validateClose(input, recount, actor)
  const record = { input, preview: recount, lateSales, submittedBy: actor, submittedAt: now.toISOString() }
  await archiveClose(tx, prior)
  await tx.update(closes).set({ record }).where(eq(closes.day, input.day))
  await reportShortages(tx, record)
  return record
}

async function sign(tx: Write, day: string, actor: string, id: string, clock: () => Date, sales: ReadSales) {
  const current = await readRecord(tx, day)
  if (!current) throw new ClosingError('Submit the close before signing.', 404)
  const record = current.input.id === id ? current : (await earlierCloses(tx, day)).find(row => row.input.id === id)
  if (!record) throw outdated()
  if (actor !== record.preview.secondSigner || actor === record.submittedBy) {
    throw new ClosingError('Only the designated second signer can sign this close.', 403)
  }
  if (record.signature) return record
  if (record !== current) throw outdated()
  if (await changedSales(tx, record.preview, sales)) {
    throw new ClosingError('Sales changed after submission. Refresh and ask the cashier to recount before signing.', 409)
  }
  const signed = { ...record, signature: { by: actor, at: clock().toISOString() } }
  await tx.update(closes).set({ record: signed }).where(eq(closes.day, day))
  return signed
}

async function loadView(tx: Read, previous: boolean, now: Date, sales: ReadSales, day?: string): Promise<Omit<ClosingView, 'accounts'>> {
  const settings = await readClosingSettings(tx)
  const window = tradingWindow(now, settings.cutoff, previous)
  const record = await readRecord(tx, day ?? window.day)
  const shortages = await listShortages(tx)
  if (record) return { ...await review(tx, settings, sales, record), shortages }
  if (day) throw new ClosingError('No close was submitted for this trading day.', 404)
  return { settings, record, shortages, preview: await previewClose(tx, window, settings, await sales(tx, window)) }
}

export function closingStore(db: PgliteDatabase, clock: () => Date, sales: ReadSales) {
  return {
    view: (previous: boolean) => db.transaction(tx => loadView(tx, previous, clock(), sales)),
    review: (day: string) => db.transaction(tx => loadView(tx, false, clock(), sales, day)),
    saved: (day: string) => readRecord(db, day),
    saveSettings: async (value: ClosingSettings) => {
      await db.insert(config).values({ id: 'store', value }).onConflictDoUpdate({ target: config.id, set: { value } })
      return value
    },
    submit: (input: ClosingInput, actor: string): Promise<ClosingRecord> => db.transaction(async tx => {
      const prior = await readRecord(tx, input.day)
      return prior ? resubmit(tx, prior, input, actor, clock(), sales) : firstSubmission(tx, input, actor, clock(), sales)
    }),
    sign: (day: string, actor: string, id: string) => db.transaction(tx => sign(tx, day, actor, id, clock, sales)),
  }
}

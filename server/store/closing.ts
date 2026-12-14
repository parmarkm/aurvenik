import { isDeepStrictEqual } from 'node:util'
import { createHash } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { ClosingError, defaultClosingSettings, type ClosingInput, type ClosingRecord, type ClosingSettings } from '../../shared/closing'
import type { SalesSummary } from '../../shared/contracts'
import { closingStock } from './closingStock'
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
type ReadSales = (tx: Read, window: ReturnType<typeof tradingWindow>) => Promise<SalesSummary>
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
function hash(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}
async function previewClose(tx: Read, window: ReturnType<typeof tradingWindow>, settings: ClosingSettings, sales: ReadSales) {
  const report = await sales(tx, window)
  const stock = await closingStock(tx, window, new Set(report.sales.map(sale => sale.operationId)))
  const data = { day: window.day, ...settings, stock, cash: report.total, orders: report.count }
  return { ...data, version: hash(data) }
}

function validateClose(input: ClosingInput, preview: Awaited<ReturnType<typeof previewClose>>, actor: string) {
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
    throw new ClosingError('A close has already been submitted for this trading day.', 409)
  }
  return prior
}

export function closingStore(db: PgliteDatabase, clock: () => Date, sales: ReadSales) {
  return {
    view: (previous: boolean) => db.transaction(async tx => {
      const settings = await readClosingSettings(tx)
      const window = tradingWindow(clock(), settings.cutoff, previous)
      const record = await readRecord(tx, window.day)
      return { settings, preview: record?.preview ?? await previewClose(tx, window, settings, sales), record }
    }),
    saved: (day: string) => readRecord(db, day),
    saveSettings: async (value: ClosingSettings) => {
      await db.insert(config).values({ id: 'store', value }).onConflictDoUpdate({ target: config.id, set: { value } })
      return value
    },
    submit: (input: ClosingInput, actor: string) => db.transaction(async tx => {
      const prior = await readRecord(tx, input.day)
      if (prior) return replayClose(prior, input, actor)
      const settings = await readClosingSettings(tx)
      const now = clock()
      const window = [false, true].map(previous => tradingWindow(now, settings.cutoff, previous)).find(day => day.day === input.day)
      if (!window) throw new ClosingError('Choose the current or previous trading day.', 400)
      const preview = await previewClose(tx, window, settings, sales)
      validateClose(input, preview, actor)
      const record = { input, preview, submittedBy: actor, submittedAt: now.toISOString() }
      await tx.insert(closes).values({ day: input.day, record })
      return record
    }),
    sign: (day: string, actor: string) => db.transaction(async tx => {
      const record = await readRecord(tx, day)
      if (!record) throw new ClosingError('Submit the close before signing.', 404)
      if (actor !== record.preview.secondSigner || actor === record.submittedBy) {
        throw new ClosingError('Only the designated second signer can sign this close.', 403)
      }
      if (record.signature) return record
      const signed = { ...record, signature: { by: actor, at: clock().toISOString() } }
      await tx.update(closes).set({ record: signed }).where(eq(closes.day, day))
      return signed
    }),
  }
}

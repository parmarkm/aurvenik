import { randomBytes, scrypt } from 'node:crypto'
import { promisify } from 'node:util'
import { eq, sql } from 'drizzle-orm'
import { boolean, integer, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { OtpSettingsError, type OtpChange } from '../../../shared/otpSettings'

const changes = pgTable('otp_settings_events', {
  operationId: text('operation_id').primaryKey(),
  revision: integer().notNull().unique(),
  actor: text().notNull(),
  enabled: boolean().notNull(),
  salt: text().notNull(),
  fingerprint: text().notNull(),
})

const config = pgTable('otp_settings', {
  singleton: boolean().primaryKey(),
  revision: integer().notNull(),
  url: text().notNull(),
  slot: text(),
})

export async function initializeOtpSettings(db: PgliteDatabase) {
  await db.execute(sql`
    DO $$ BEGIN
      CREATE TABLE IF NOT EXISTS otp_settings_events (
        operation_id text PRIMARY KEY, revision integer UNIQUE NOT NULL CHECK (revision > 0),
        actor text NOT NULL, enabled boolean NOT NULL, salt text NOT NULL, fingerprint text NOT NULL
      );
      CREATE TABLE IF NOT EXISTS otp_settings (
        singleton boolean PRIMARY KEY CHECK (singleton), revision integer NOT NULL REFERENCES otp_settings_events(revision),
        url text NOT NULL, slot text, CHECK ((slot IS NULL) = (url = ''))
      );
    END $$
  `)
}

type Reader = Pick<PgliteDatabase, 'select'>
export type Writer = Pick<PgliteDatabase, 'select' | 'insert' | 'execute'>
export type Configuration = Omit<typeof config.$inferSelect, 'singleton'>

export async function current(tx: Reader): Promise<Configuration> {
  const [active] = await tx.select().from(config).limit(1)
  return active ?? { revision: 0, url: '', slot: null }
}

// Bind an approval to the normalized change without keeping a reusable secret or a fast token hash.
const derive = promisify(scrypt)

async function proof(input: OtpChange, salt: string) {
  const request = input.enabled ? [input.revision, input.url, input.token] : [input.revision]
  const digest = await derive(JSON.stringify(request), Buffer.from(salt, 'hex'), 32) as Buffer
  return digest.toString('hex')
}

export async function review(tx: Writer, input: OtpChange, actor: string) {
  await tx.execute(sql`LOCK TABLE otp_settings_events IN SHARE ROW EXCLUSIVE MODE`)
  const row = await current(tx)
  const [prior] = await tx.select().from(changes).where(eq(changes.operationId, input.operationId))
  if (prior) {
    if (prior.actor !== actor || prior.fingerprint !== await proof(input, prior.salt)) {
      throw new OtpSettingsError('This approval belongs to another change or operator.', 409)
    }
    return { row, replay: true }
  }
  if (row.revision !== input.revision) throw new OtpSettingsError('OTP settings changed. Reload and review again.', 409)
  return { row, replay: false }
}

export async function record(tx: Writer, input: OtpChange, actor: string, next: Configuration) {
  const salt = randomBytes(16).toString('hex')
  await tx.insert(changes).values({
    operationId: input.operationId, enabled: input.enabled, actor, revision: next.revision,
    salt, fingerprint: await proof(input, salt),
  })
  await tx.insert(config).values({ ...next, singleton: true })
    .onConflictDoUpdate({ target: config.singleton, set: next })
}

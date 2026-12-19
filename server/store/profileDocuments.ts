import { eq, sql } from 'drizzle-orm'
import { customType, integer, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { ProfileInput, ProfileRecord } from '../../shared/profile'
import { profileFile } from '../profileFile'
import { CompanyError } from './company'

const binary = customType<{ data: Buffer; driverData: Uint8Array }>({
  dataType: () => 'bytea',
  fromDriver: data => Buffer.from(data),
})

const files = pgTable('company_document_files', {
  revision: integer().primaryKey(),
  mime: text().notNull(),
  data: binary('data').notNull(),
})

export const createDocuments = sql`
  CREATE TABLE IF NOT EXISTS company_document_files (
    revision integer PRIMARY KEY REFERENCES company_profile_history(revision),
    mime text NOT NULL CHECK (mime IN ('application/pdf', 'image/png')),
    data bytea NOT NULL CHECK (octet_length(data) BETWEEN 1 AND 6291456)
  )
`

function validLink(records: ProfileRecord[], { relatedId, kind }: ProfileInput['values']) {
  const required = kind === 'Signature' ? 'directors' : kind === 'Payment QR' ? 'banks' : undefined
  if (!relatedId) return !required
  const target = records.find(row => row.recordId === relatedId)
  if (!target) return false
  return required ? target.section === required : ['directors', 'banks', 'licences'].includes(target.section)
}

export function checkDocument(records: ProfileRecord[], input: ProfileInput) {
  const previous = records.find(row => row.section === 'documents' && row.recordId === input.recordId)?.values
  if (previous && (previous.kind !== input.values.kind || previous.relatedId !== input.values.relatedId)) {
    throw new CompanyError('Keep the original document type and linked record for a new version.', 400)
  }
  if (!validLink(records, input.values)) throw new CompanyError('Check the link to the company record.', 400)
}

export async function readDocument(tx: Pick<PgliteDatabase, 'select'>, revision: number) {
  const [row] = await tx.select().from(files).where(eq(files.revision, revision))
  if (row) return { file: 'data:' + row.mime + ';base64,' + row.data.toString('base64') }
}

export async function insertDocument(tx: Pick<PgliteDatabase, 'insert'>, revision: number, file: string) {
  await tx.insert(files).values({ revision, ...profileFile(file) })
}

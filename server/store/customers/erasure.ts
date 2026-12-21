import { eq, sql } from 'drizzle-orm'
import { integer, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { CustomerError, customerErasureSchema, type CustomerErasure } from '../../../shared/customers'
import { hasStaffPermission, type StaffIdentity } from '../../../shared/staff'
import { write } from '../activity/context'
import { authorize, checkSession, type Access, type Reader, type Writer } from './access'
import { current, lockEvents, redactProfiles, usedApproval } from './rows'

const erasures = pgTable('customer_erasures', {
  operationId: text('operation_id').primaryKey(),
  customerId: text('customer_id').notNull().unique(),
  companyId: text('company_id').notNull(),
  revision: integer().notNull(),
  actor: text().notNull(),
  at: text().notNull(),
})

// Each row represents a confirmed identity and retention review. Store no
// identity documents, descriptions of the request or customer details.
export const createErasures = sql`
  CREATE TABLE IF NOT EXISTS customer_erasures (
    operation_id text PRIMARY KEY, customer_id text UNIQUE NOT NULL, company_id text NOT NULL,
    revision integer NOT NULL, actor text NOT NULL, at text NOT NULL,
    FOREIGN KEY (customer_id, revision) REFERENCES customer_events(customer_id, revision)
  )
`

function collision(): never {
  throw new CustomerError('This approval belongs to another change or operator.', 409)
}

async function priorApproval(tx: Reader, operationId: string) {
  const [row] = await tx.select().from(erasures).where(eq(erasures.operationId, operationId))
  return row
}

export async function guardApproval(tx: Reader, operationId: string) {
  if (await priorApproval(tx, operationId)) collision()
}

async function apply(tx: Writer, { actor, companyId }: Access, input: CustomerErasure, at: string) {
  const { id, operationId, revision } = input
  const prior = await priorApproval(tx, operationId)
  if (prior) {
    if (prior.actor !== actor || prior.companyId !== companyId || prior.customerId !== id || prior.revision !== revision) {
      collision()
    }
    return
  }
  if (id === operationId || await usedApproval(tx, operationId)) collision()
  const customer = await current(tx, companyId, id)
  if (customer?.revision !== revision) throw new CustomerError('Find the customer again before erasing.', 409)
  await redactProfiles(tx, companyId, id)
  await tx.insert(erasures).values({ operationId, customerId: id, revision, actor, companyId, at })
}

export async function erase(db: PgliteDatabase, clock: () => Date, input: CustomerErasure, user: StaffIdentity) {
  if (!hasStaffPermission(user.role, 'admin')) throw new CustomerError('Only the Owner can erase a customer profile.', 403)
  const parsed = customerErasureSchema.safeParse(input)
  if (!parsed.success) throw new CustomerError('Review identity and retention before confirming erasure.')
  return write(db, async tx => {
    await tx.execute(lockEvents)
    const access = await authorize(tx, user)
    await apply(tx, access, parsed.data, clock().toISOString())
    checkSession()
    return { erased: true } as const
  })
}

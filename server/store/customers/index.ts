import type { PgliteDatabase } from 'drizzle-orm/pglite'
import {
  CustomerError, customerRefSchema, customerSchema, lookupSchema, nextCustomer, privacyNotice, proofSchema, verifiedCustomer,
  privatePermissions, type CustomerLookup, type CustomerRef,
} from '../../../shared/customers'
import type { StaffIdentity } from '../../../shared/staff'
import type { CustomerService } from '../../ports/customers'
import { write } from '../activity/context'
import { auditAccess, authorize, checkSession, type Access, type Reader } from './access'
import { createErasures, erase, guardApproval } from './erasure'
import { createLinks, orders } from './orders'
import { append, byPhone, createEvents, current, lockEvents, replay, type Command } from './rows'

export { prepareCustomerSale } from './orders'

type Clock = () => Date

export async function initializeCustomers(db: PgliteDatabase) {
  await db.execute(createEvents)
  await db.execute(createLinks)
  await db.execute(createErasures)
}

function read<T>(db: PgliteDatabase, user: StaffIdentity, query: (tx: Reader, companyId: string) => Promise<T>) {
  return db.transaction(async tx => {
    const { companyId } = await authorize(tx, user)
    const result = await query(tx, companyId)
    checkSession()
    return result
  }, { accessMode: 'read only', isolationLevel: 'repeatable read' })
}

function missing(): never {
  throw new CustomerError('Customer profile is unavailable. Find the customer again.', 409)
}

async function prepare(tx: Reader, { actor, companyId }: Access, input: Command, at: string) {
  const previous = await current(tx, companyId, input.id)
  if ('challengeId' in input) {
    if (!previous) missing()
    return { previous, next: verifiedCustomer(previous, input, actor, at) }
  }
  if ('contact' in input) {
    if (!previous || previous.revision !== input.revision) missing()
    const { id, revision, operationId, consent, contact, campaign } = input
    const profile = { ...previous.profile, contact, campaign }
    const approval = { id, revision, operationId, consent, profile }
    return { previous, next: nextCustomer(previous, approval, companyId, actor, at) }
  }
  const next = nextCustomer(previous, input, companyId, actor, at)
  const owner = await byPhone(tx, companyId, next.profile.phone)
  if (owner && owner.id !== next.id) throw new CustomerError('Another customer already uses this number.', 409)
  return { previous, next }
}

function commit(db: PgliteDatabase, clock: Clock, input: Command, user: StaffIdentity, version?: typeof privacyNotice.notice) {
  return write(db, async tx => {
    await tx.execute(lockEvents)
    const access = await authorize(tx, user)
    await guardApproval(tx, input.operationId)
    const notice = version && { version, adult: privacyNotice.adult }
    const prior = await replay(tx, access, input, notice)
    if (prior) {
      checkSession()
      return prior
    }
    const { previous, next } = await prepare(tx, access, input, clock().toISOString())
    const result = await append(tx, previous, input, next, notice)
    checkSession()
    return result
  })
}

async function find(tx: Reader, companyId: string, input: CustomerLookup) {
  const parsed = lookupSchema.safeParse(input)
  if (!parsed.success) throw new CustomerError('Check the phone number and permission to search.')
  return (await byPhone(tx, companyId, parsed.data.phone)) ?? null
}

async function target(tx: Reader, companyId: string, ref: CustomerRef) {
  const parsed = customerRefSchema.safeParse(ref)
  if (!parsed.success) throw new CustomerError('Check the selected customer.')
  return (await current(tx, companyId, parsed.data.id)) ?? missing()
}

function readers(db: PgliteDatabase): Pick<CustomerService, 'find' | 'lookup' | 'target' | 'history' | 'auditAccess'> {
  return {
    find: (input, user) => read(db, user, (tx, companyId) => find(tx, companyId, input)),
    lookup: (input, user) => read(db, user, async (tx, companyId) => {
      const customer = await find(tx, companyId, input)
      return { customer, orders: customer ? await orders(tx, customer.id) : [] }
    }),
    target: (ref, user) => read(db, user, (tx, companyId) => target(tx, companyId, ref)),
    history: (ref, user) => read(db, user, async (tx, companyId) => {
      const customer = await target(tx, companyId, ref)
      if (customer.revision !== ref.revision) missing()
      return orders(tx, customer.id)
    }),
    auditAccess: (purpose, user, ref) => auditAccess(db, purpose, user, ref),
  }
}

export function customerStore(db: PgliteDatabase, clock: Clock): CustomerService {
  return {
    ...readers(db),
    erase: (input, user) => erase(db, clock, input, user),
    permissions: async (input, user) => {
      const parsed = privatePermissions.safeParse(input)
      if (!parsed.success) throw new CustomerError('Check the notice and both customer permissions.')
      return commit(db, clock, parsed.data, user, parsed.data.notice)
    },
    save: async (input, user, notice) => {
      const parsed = customerSchema.safeParse(input)
      if (!parsed.success || (notice !== undefined && notice !== privacyNotice.notice)) {
        throw new CustomerError('Check customer details and permission to save.')
      }
      return commit(db, clock, parsed.data, user, notice)
    },
    verify: async (proof, user) => {
      const parsed = proofSchema.safeParse(proof)
      if (!parsed.success) throw new CustomerError('Check the phone verification request.')
      return commit(db, clock, parsed.data, user)
    },
  }
}

import type { PgliteDatabase } from 'drizzle-orm/pglite'
import {
  CustomerError, customerRefSchema, customerSchema, lookupSchema, nextCustomer, proofSchema, verifiedCustomer,
  type CustomerInput, type CustomerProof,
} from '../../../shared/customers'
import type { StaffIdentity } from '../../../shared/staff'
import type { CustomerService } from '../../ports/customers'
import { write } from '../activity/context'
import { authorize, checkSession, type Access, type Reader } from './access'
import { createLinks, orders } from './orders'
import { append, byPhone, createEvents, current, lockEvents, replay } from './rows'

export { prepareCustomerSale } from './orders'

type Clock = () => Date
type Command = CustomerInput | CustomerProof

export async function initializeCustomers(db: PgliteDatabase) {
  await db.execute(createEvents)
  await db.execute(createLinks)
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
  const next = nextCustomer(previous, input, companyId, actor, at)
  const owner = await byPhone(tx, companyId, next.profile.phone)
  if (owner && owner.id !== next.id) throw new CustomerError('Another customer already uses this number.', 409)
  return { previous, next }
}

function commit(db: PgliteDatabase, clock: Clock, input: Command, user: StaffIdentity) {
  return write(db, async tx => {
    await tx.execute(lockEvents)
    const access = await authorize(tx, user)
    const prior = await replay(tx, access, input)
    if (prior) {
      checkSession()
      return prior
    }
    const { previous, next } = await prepare(tx, access, input, clock().toISOString())
    const result = await append(tx, previous, input, next)
    checkSession()
    return result
  })
}

export function customerStore(db: PgliteDatabase, clock: Clock): CustomerService {
  return {
    lookup: (input, user) => read(db, user, async (tx, companyId) => {
      const parsed = lookupSchema.safeParse(input)
      if (!parsed.success) throw new CustomerError('Check the phone number and permission to search.')
      const customer = await byPhone(tx, companyId, parsed.data.phone)
      return { customer: customer ?? null, orders: customer ? await orders(tx, customer.id) : [] }
    }),
    target: (ref, user) => read(db, user, async (tx, companyId) => {
      const parsed = customerRefSchema.safeParse(ref)
      if (!parsed.success) throw new CustomerError('Check the selected customer.')
      return (await current(tx, companyId, parsed.data.id)) ?? missing()
    }),
    save: async (input, user) => {
      const parsed = customerSchema.safeParse(input)
      if (!parsed.success) throw new CustomerError('Check customer details and permission to save.')
      return commit(db, clock, parsed.data, user)
    },
    verify: async (proof, user) => {
      const parsed = proofSchema.safeParse(proof)
      if (!parsed.success) throw new CustomerError('Check the phone verification request.')
      return commit(db, clock, parsed.data, user)
    },
  }
}

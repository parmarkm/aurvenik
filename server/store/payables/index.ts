import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { PayableError, payableSchema, previewPayable, type PayableBook, type PayableEntry,
  type PayableInput } from '../../../shared/payables'
import type { StaffIdentity } from '../../../shared/staff'
import type { PayablesService } from '../../ports/payables'
import { write } from '../activity/context'
import { appendAccounts, appendPayableJournal, lockBooks } from '../books'
import { findInvoice } from '../materialBillsRows'
import { markManaged, settlePayable } from '../materialSettlements'
import { lockProcurement } from '../procurement/rows'
import { appendEntry, lockPayables, replay, type Writer } from './rows'
import { authorize, checkSession, snapshot } from './snapshot'

export { createPayables } from './rows'

type Clock = () => Date

async function lock(tx: Writer, { change }: PayableInput) {
  await tx.execute(lockPayables)
  await lockBooks(tx)
  await tx.execute(lockProcurement)
  if ('billId' in change) await findInvoice(tx, change.billId, true)
}

function prepare(book: PayableBook, input: PayableInput) {
  if (book.books.company?.id !== input.companyId || book.revision !== input.revision || book.token !== input.token) {
    throw new PayableError('Supplier, invoice or accounting records changed. Refresh Payables and review again.', 409)
  }
  try {
    return previewPayable(book, input)
  } catch (error) {
    if (error instanceof RangeError) throw new PayableError(error.message, 400)
    throw error
  }
}

async function commit(tx: Writer, { books }: PayableBook, entry: PayableEntry) {
  const { operationId, companyId, actor, at, change, effect } = entry
  if (effect.accounts?.length) await appendAccounts(tx, books, effect.accounts, actor, at)
  if (change.action === 'postBill') await markManaged(tx, change.billId)
  if (effect.settlement) await settlePayable(tx, effect.settlement, actor, new Date(at))
  if (effect.journal) {
    const input = { id: operationId, companyId, revision: books.revision, change: effect.journal }
    await appendPayableJournal(tx, input, actor, at)
  }
  return appendEntry(tx, entry)
}

function save(db: PgliteDatabase, clock: Clock, command: PayableInput, user: StaffIdentity) {
  const parsed = payableSchema.safeParse(command)
  if (!parsed.success) throw new PayableError('Review the payable details and supporting evidence.', 400)
  const input = parsed.data
  return write(db, async tx => {
    await lock(tx, input)
    const access = await authorize(tx, user)
    const saved = await replay(tx, input, access.actor)
    if (saved) {
      checkSession()
      return saved
    }
    const now = clock()
    const book = await snapshot(tx, access, now)
    const effect = prepare(book, input)
    const entry = { ...input, actor: access.actor, at: now.toISOString(), revision: book.revision + 1, effect }
    const result = await commit(tx, book, entry)
    checkSession()
    return result
  })
}

export function payablesStore(db: PgliteDatabase, clock: Clock): PayablesService {
  return {
    read: user => db.transaction(async tx => {
      const access = await authorize(tx, user)
      const book = await snapshot(tx, access, clock())
      checkSession()
      return book
    }, { accessMode: 'read only', isolationLevel: 'repeatable read' }),
    save: async (command, user) => save(db, clock, command, user),
  }
}

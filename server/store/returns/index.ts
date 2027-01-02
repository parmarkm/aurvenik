import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { CompanyError } from '../../../shared/company'
import { receiptNumber, returnConfirmation, returnRequest, type ReturnAction } from '../../../shared/returns'
import type { StaffIdentity } from '../../../shared/staff'
import type { SaleReturnService } from '../../ports/returns'
import { write } from '../activity/context'
import { authority, checkSession, type Grant } from './access'
import { record } from './confirm'
import { inspect, prepare } from './review'
import { pendingReturns } from './rows'

type Reader = Pick<PgliteDatabase, 'select' | 'selectDistinctOn'>
type Read<T> = (tx: Reader, grant: Grant) => Promise<T>

function read<T>(db: PgliteDatabase, user: StaffIdentity, action: ReturnAction, work: Read<T>) {
  return db.transaction(async tx => {
    const result = await work(tx, await authority(tx, user, action))
    checkSession()
    return result
  }, { accessMode: 'read only', isolationLevel: 'repeatable read' })
}

function save(db: PgliteDatabase, clock: () => Date): SaleReturnService['confirm'] {
  return async (input, user) => {
    const parsed = returnConfirmation.safeParse(input)
    if (!parsed.success) throw new CompanyError('Check the confirmation and reviewed details.', 400)
    return write(db, async tx => {
      const grant = await authority(tx, user, parsed.data.request.action)
      const result = await record(tx, grant, parsed.data, clock)
      checkSession()
      return result
    })
  }
}

export function saleReturnStore(db: PgliteDatabase, clock: () => Date): SaleReturnService {
  return {
    pending: user => read(db, user, 'list', pendingReturns),
    async lookup(receipt, user) {
      if (!receiptNumber.safeParse(receipt).success) throw new CompanyError('Check the receipt number.', 400)
      return read(db, user, 'lookup', async (tx, grant) => (await inspect(tx, grant, receipt, clock())).view)
    },
    async review(input, user) {
      const parsed = returnRequest.safeParse(input)
      if (!parsed.success) throw new CompanyError('Check the sale return details before review.', 400)
      return read(db, user, parsed.data.action, async (tx, grant) => (await prepare(tx, grant, parsed.data, clock())).review)
    },
    confirm: save(db, clock),
  }
}

import { createHash } from 'node:crypto'
import { returnableQuantity } from '../../../shared/materialSettlement'
import { PayableError, type PayableBook } from '../../../shared/payables'
import { hasStaffPermission, type StaffIdentity } from '../../../shared/staff'
import { currentOperator, sessionCurrent } from '../../operator'
import { readBooks } from '../books'
import { readInventory } from '../inventory'
import { readMaterialBills } from '../materialBillsRows'
import { readMaterialSettlements } from '../materialSettlements'
import { readReceiving } from '../procurement/rows'
import { readDirectory } from '../staffDirectoryRows'
import { readTax } from '../tax'
import { tradingWindow } from '../tradingDay'
import { history, type Reader } from './rows'

function denied(): never {
  throw new PayableError('Sign in as the Owner to review supplier accounts.', 403)
}

export function checkSession() {
  if (!sessionCurrent()) denied()
}

export async function authorize(tx: Reader, user: StaffIdentity) {
  checkSession()
  if (!user.username.trim() || !hasStaffPermission(user.role, 'admin')) denied()
  const operator = currentOperator()
  if (operator !== undefined && user.username !== operator) denied()
  const directory = await readDirectory(tx)
  const account = directory.accounts.find(row => row.username === user.username)
  if (directory.revision && (!account?.active || account.role !== user.role)) denied()
  return { actor: user.username, directoryRevision: directory.revision }
}

type Access = Awaited<ReturnType<typeof authorize>>

// Retain only metadata for purchase documents. Attachments stay under their owner's access checks.
export async function snapshot(tx: Reader, access: Access, now: Date): Promise<PayableBook> {
  const books = await readBooks(tx)
  const { sites, registrations, checks } = await readTax(tx)
  const { records, entries: supply } = await readReceiving(tx)
  const entries = await history(tx, books.company?.id)
  const bills = await readMaterialBills(tx)
  const view = await readInventory(tx, now, bills, 'all')
  const returnable = Object.fromEntries((view.lots ?? []).map(lot =>
    [lot.receiptId, returnableQuantity(view, lot.receiptId)]))
  const state = {
    books, sites, registrations, supply, entries, bills, returnable,
    checks: checks.filter(row => row.document.flow === 'purchase'),
    suppliers: records.filter(row => row.action === 'supplier'),
    settlements: await readMaterialSettlements(tx),
    revision: entries.at(-1)?.revision ?? 0,
    today: tradingWindow(now, '00:00').day,
  }
  const token = createHash('sha256').update(JSON.stringify([access, state])).digest('hex')
  return { ...state, token }
}

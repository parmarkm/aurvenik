import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { DirectoryError } from '../../../shared/directory'
import { hasStaffPermission, type StaffIdentity } from '../../../shared/staff'
import type { SupplyBook } from '../../../shared/supply'
import { readMaterialBills } from '../materialBillsRows'
import { readMaterialCatalog } from '../materialCatalog'
import { readReceiving } from '../procurement/rows'
import { readSites } from '../sites'
import { readSupply, supplyFile } from '../supplyRows'
import { supplyLots } from '../supplyStock'
import { readMapping, readStaffScope } from '../workforce'

type Reader = Pick<PgliteDatabase, 'select' | 'execute'>
type Sites = SupplyBook['sites']

function denied() {
  return new DirectoryError('Choose a receiving site assigned to this account.', 403)
}

export async function receivingSites(tx: Reader, user: StaffIdentity) {
  if (!user.username.trim() || !hasStaffPermission(user.role, 'production')) throw denied()
  const sites = await readSites(tx)
  if (user.role === 'admin') return sites
  const scope = await readStaffScope(tx, user)
  if (scope && (scope.blocked || !scope.materialReceipt)) throw denied()
  const mapping = await readMapping(tx)
  const assigned = sites.filter(site => site.id === mapping?.bakeryId)
  if (!assigned.length) throw denied()
  return assigned
}

export function requireSite(sites: Sites, id?: string) {
  if (!sites.some(site => site.id === id)) throw denied()
}

export async function document(tx: Reader, user: StaffIdentity, operationId: string) {
  const sites = await receivingSites(tx, user)
  const entry = (await readSupply(tx)).find(row => row.operationId === operationId)
  requireSite(sites, entry?.siteId)
  if (!entry?.evidence) throw denied()
  const data = await supplyFile(tx, operationId)
  if (!data) throw denied()
  const { name, type } = entry.evidence
  return { name, type, data }
}

// PO authority and supplier invoice identity span sites. Scope the result only after checks.
export async function snapshot(tx: Reader, now: Date, sites: Sites): Promise<SupplyBook> {
  const { records: procurement, entries } = await readReceiving(tx)
  return {
    sites, entries, items: await readMaterialCatalog(tx),
    procurement, bills: await readMaterialBills(tx),
    lots: await supplyLots(tx, now),
  }
}

export async function readBook(tx: Reader, user: StaffIdentity, now: Date) {
  const sites = await receivingSites(tx, user)
  const book = await snapshot(tx, now, sites)
  const allowed = new Set(sites.map(site => site.id))
  return {
    ...book,
    entries: book.entries.filter(row => allowed.has(row.siteId)),
    lots: book.lots.filter(row => allowed.has(row.siteId)),
    bills: book.bills.filter(row => !row.siteId || allowed.has(row.siteId)),
  }
}

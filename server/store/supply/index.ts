import { isDeepStrictEqual } from 'node:util'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { MaterialError } from '../../../shared/materials'
import type { StaffIdentity } from '../../../shared/staff'
import { supplySchema, type SupplyBook, type SupplyEntry, type SupplyInput } from '../../../shared/supply'
import type { SupplyService } from '../../ports/supply'
import { checkSupplyFile } from '../../profileFile'
import { activeTrial, hasTrial } from '../studio'
import { write } from '../activity/context'
import { lockProcurement } from '../procurement/rows'
import { findReceipt } from '../receiptRows'
import { appendSupply } from '../supplyRows'
import { match } from './invoice'
import { delivery, specification } from './receiving'
import { document, readBook, receivingSites, requireSite, snapshot } from './scope'
import { issue, reconcile } from './trial'

type Writer = Pick<PgliteDatabase, 'select' | 'execute' | 'insert'>
type Clock = () => Date

function validate(input: SupplyInput) {
  const parsed = supplySchema.safeParse(input)
  if (!parsed.success) throw new MaterialError('Check the site, quantities, dates and supporting details.', 400)
  const { evidence, ...command } = parsed.data
  if (!evidence) return { command }
  const digest = checkSupplyFile(evidence)
  const { name, type, data } = evidence
  return { command: { ...command, evidence: { name, type, digest } }, data }
}

function intent({ operationId, revision, siteId, change, actor, evidence }: SupplyEntry) {
  return { operationId, revision, siteId, actor, change: JSON.parse(JSON.stringify(change)), evidence }
}

function replay(prior: SupplyEntry, candidate: SupplyEntry) {
  if (!isDeepStrictEqual(intent(prior), intent(candidate))) {
    throw new MaterialError('This request belongs to another stock operation or operator.', 409)
  }
  return prior
}

function checkNew(book: SupplyBook, candidate: SupplyEntry) {
  const count = book.entries.filter(entry => entry.siteId === candidate.siteId).length
  if (candidate.revision !== count + 1) throw new MaterialError('Site stock changed. Refresh and review again.', 409)
  const id = candidate.operationId
  if (book.bills.some(bill => bill.operationId === id || bill.lines.some(line => line.receiptId === id))) {
    throw new MaterialError('This request is already linked to another receipt or invoice.', 409)
  }
}

async function details(tx: Writer, book: SupplyBook, entry: SupplyEntry, now: Date) {
  const { siteId, change } = entry
  switch (change.action) {
    case 'spec': return specification(book, siteId, change)
    case 'delivery': return delivery(tx, book, siteId, change, now)
    case 'invoice': return match(tx, book, entry, change)
    case 'issue': return issue(book, siteId, change)
    case 'reconcile': return reconcile(book, siteId, change)
  }
}

async function checkTrial(tx: Writer, book: SupplyBook, { siteId, change }: Pick<SupplyInput, 'siteId' | 'change'>, user: StaffIdentity) {
  if (change.action !== 'issue') return
  if (!change.runId) {
    if (!await hasTrial(tx, siteId)) return
    throw new MaterialError('Open the assigned batch in Recipes → Trials to issue materials at this site.', 409)
  }
  const lot = book.lots.find(row => row.siteId === siteId && row.receiptId === change.receiptId)
  if (!lot || !await activeTrial(tx, siteId, change.runId, user, lot.code)) {
    throw new MaterialError('Choose a lot matched to a material in your open trial before safety clearance.', 409)
  }
}

function save(db: PgliteDatabase, clock: Clock, input: SupplyInput, user: StaffIdentity) {
  const { command, data } = validate(input)
  return write(db, async tx => {
    await tx.execute(lockProcurement)
    const sites = await receivingSites(tx, user)
    requireSite(sites, command.siteId)
    const now = clock()
    const book = await snapshot(tx, now, sites)
    const candidate = { ...command, actor: user.username, at: now.toISOString(), revision: command.revision + 1 }
    const prior = book.entries.find(row => row.operationId === command.operationId)
    if (prior) return replay(prior, candidate)
    if (await findReceipt(tx, command.operationId)) throw new MaterialError('Already recorded in material stock.', 409)
    checkNew(book, candidate)
    await checkTrial(tx, book, command, user)
    const entry = { ...candidate, ...await details(tx, book, candidate, now) }
    await appendSupply(tx, entry, data)
    return entry
  })
}

export function supplyStore(db: PgliteDatabase, clock: Clock): SupplyService {
  const options = { accessMode: 'read only', isolationLevel: 'repeatable read' } as const
  return {
    read: user => db.transaction(tx => readBook(tx, user, clock()), options),
    save: async (input, user) => save(db, clock, input, user),
    file: (id, user) => db.transaction(tx => document(tx, user, id), options),
  }
}

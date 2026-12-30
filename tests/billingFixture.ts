import { approveRecipe, stockCoffee } from './cleared-sale'
import { randomUUID } from 'node:crypto'
import type { openStore } from '../server/store'
import { preparePracticeStock } from '../server/store/practiceStock'
import type { BillChange, BillDraft, BillApproval, BillOrder } from '../shared/billing'
import { suggestedCodes } from '../shared/billingJournal'

type Store = Awaited<ReturnType<typeof openStore>>
export const billingOwner = { username: 'fixture-owner', role: 'admin' } as const
export const billingClock = () => new Date('2026-12-21T09:30:00.000Z')
const actor = billingOwner.username
export const terms = { days: 14, advance: 'none' } as const

async function premises(store: Store, from: string, through: string) {
  const company = await store.company.create({
    id: randomUUID(), expected: null, legalName: 'Example Foods Private Limited', companyType: 'private-limited',
  }, actor)
  await store.company.linkBrand({ id: randomUUID(), companyId: company.id, name: 'Aurvenik' }, actor)
  const base = { companyId: company.id, stateCode: '27' }
  const bakery = await store.company.addSite({
    ...base, id: randomUUID(), code: 'BAK', location: 'Basement', activities: ['bakery'],
  }, actor)
  const cafe = await store.company.addSite({
    ...base, id: randomUUID(), code: 'CAF', location: 'Ground floor', activities: ['cafe', 'retail', 'wholesale'],
  }, actor)
  await store.company.recordRegistration({
    id: randomUUID(), siteId: cafe.id, status: 'registered', gstin: '27ABCDE1234F1Z5', from, through,
  }, actor)
  await store.books.saveBook({
    companyId: company.id, revision: 0, id: randomUUID(), change: { kind: 'period', start: from, end: through },
  }, actor)
  return { company, cafe, bakery }
}

type Premises = Awaited<ReturnType<typeof premises>>

async function linkOutlet(store: Store, { cafe, bakery, company }: Premises) {
  const { directory } = await store.workforce.read()
  if (!directory.revision) return
  const mapping = { outletId: cafe.id, bakeryId: bakery.id }
  await store.workforce.save({
    companyId: company.id, id: randomUUID(), revision: 0, directoryRevision: directory.revision,
    change: { kind: 'mapping', mapping },
  }, actor)
}

async function rules(store: Store, { cafe, company }: Premises, from: string, through: string) {
  const examples = [
    ['cafe', 'Cappuccino', 'restaurant', 500], ['retail', 'Sourdough Loaf', 'goods', 500],
    ['wholesale', 'Sourdough Loaf', 'goods', 500], ['cafe', 'Iced Latte', 'restaurant', 0],
  ] as const
  for (const [revision, [activity, item, supply, gstBps]] of examples.entries()) {
    await store.tax.saveRule({
      id: randomUUID(), revision, companyId: company.id, rule: {
        from, through, siteId: cafe.id, activity, item, supply, flow: 'sale',
        code: supply === 'restaurant' ? '996331' : '1905', treatment: gstBps ? 'taxable' : 'exempt',
        gstBps, cessBps: 0, reverse: false, authority: 'Test only', source: 'Exercise',
        jurisdiction: 'Domestic', conditions: 'Test sale', example: 'Example values', reviewer: 'Practice owner',
      },
    }, actor)
  }
}

export function billingActions(store: Store) {
  const { billing } = store
  const read = (receipt?: number) => billing.read(billingOwner, receipt)
  async function draft(change: BillChange): Promise<BillDraft> {
    const { companyId, revision } = await read()
    return { id: randomUUID(), companyId, revision, change }
  }
  async function proposal(change: BillChange): Promise<BillApproval> {
    const input = await draft(change)
    const { proof } = await billing.preview(input, billingOwner)
    return { ...input, proof }
  }
  const save = async (change: BillChange) => billing.save(await proposal(change), billingOwner)
  return { read, proposal, draft, save, owner: billingOwner }
}

export async function setupBilling(store: Store, withSetup = true) {
  const { today } = await store.batches.read()
  const firstYear = Number(today.slice(0, 4)) - Number(today.slice(5, 7) < '04')
  const start = firstYear + '-04-01', end = firstYear + 1 + '-03-31'
  const sites = await premises(store, start, end)
  await linkOutlet(store, sites)
  await rules(store, sites, start, end)
  await preparePracticeStock(store)
  if ((await store.recipes.list()).some(row => row.productId === 'coffee')) await approveRecipe(store, 'coffee')
  else await stockCoffee(store, 10)
  const actions = billingActions(store)
  if (withSetup) await actions.save({ kind: 'setup', policy: { mapping: suggestedCodes, terms } })
  return { ...sites, ...actions, today, start, end }
}

export function walkIn(siteId: string, productId = 'coffee'): BillOrder {
  return {
    siteId, market: 'retail', channel: 'dine-in', settlement: 'cash',
    lines: [{
      productId, quantity: 1, activity: 'cafe', supply: 'restaurant',
      place: 'performance', placeState: '27', inclusive: true, discount: 0,
    }],
  }
}

export function wholesale(siteId: string, quantity = 2): BillOrder {
  return {
    siteId, market: 'wholesale', channel: 'delivery', settlement: 'credit', consent: 'DPDP-1',
    buyer: { name: 'Example Buyer', address: 'Market Lane', state: '29', pin: '560001', gstin: '29ABCDE1234F1Z5' },
    lines: [{
      productId: 'bread', quantity, activity: 'wholesale', supply: 'goods',
      place: 'delivery', placeState: '29', inclusive: false, discount: 0,
    }],
  }
}

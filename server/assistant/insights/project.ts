import type { InsightTopic } from '../../../shared/insights'
import { defaultSettings, type Settings } from '../../../shared/settings'
import { hasStaffPermission, type StaffRole } from '../../../shared/staff'
import type { StaffSource } from '../../directory'
import type { Services } from '../../ports'
import { ApiFailure } from '../transport'
import * as counter from './counter'
import type { Evidence } from './evidence'
import * as org from './organization'
import * as production from './production'
import * as stock from './stock'

// Only read operations can enter an answer. Optional providers stay lazy so
// one unavailable module never disables another module's reports.
type Methods = {
  activity: 'read'; company: 'profile' | 'books' | 'sites' | 'registrations'; books: 'books'; dashboard: 'read'
  closing: 'view'; holds: 'list'; menu: 'read'; recipes: 'list'; settings: 'read'
  shortages: 'list'; planningCalendar: 'read'; materialSettlements: 'read'
  inventory: 'read'; intelligence: 'latest'; procurement: 'read'; materialBills: 'read'
}
type Provider<K extends keyof Methods> = K extends 'company' ? Services[K] & Partial<Services['books']> : Services[K]
type PayableSnapshot = Pick<Awaited<ReturnType<Services['materialBook']>>, 'bills' | 'settlements'>
export type Reads = Pick<Services, 'today'> & { materialBook?(): Promise<PayableSnapshot> } & {
  [K in keyof Methods]?: Pick<Provider<K>, Methods[K] & keyof Provider<K>>
}
type Context = {
  staff: Pick<StaffSource, 'read'>
  currentAI: () => Promise<Settings['ai']>
  role: StaffRole
}

function required<T>(reader: T | undefined) {
  if (!reader) throw new ApiFailure('unavailable', 'This report is unavailable on this counter.')
  return reader
}

function ledger(store: Reads) {
  if (store.books) return store.books.books()
  if (store.company?.books) return store.company.books()
  throw new ApiFailure('unavailable', 'Practice books are unavailable on this counter.')
}

function organizationReports(store: Reads, staff: Context['staff']) {
  return {
    staff: async () => org.staff(await staff.read()),
    activity: async () => org.activity(await required(store.activity).read({ search: '' })),
    books: async () => org.books(await ledger(store)),
    company: async () => org.company(await required(store.company).profile()),
    sites: async () => org.sites(await required(store.company).sites()),
    registrations: async () => org.registrations(await required(store.company).registrations()),
  }
}

export function project(topic: InsightTopic, store: Reads, { staff, currentAI, role }: Context) {
  const settings = async () => ({ ...defaultSettings, ...await required(store.settings).read() })
  const live = () => required(store.dashboard).read(false, topic === 'dashboard' && hasStaffPermission(role, 'production'))
  const reports: Record<InsightTopic, () => Promise<Evidence>> = {
    ...stockReports(live),
    ...productionReports(store),
    sales: async () => counter.sales(await store.today()),
    order: async () => counter.orders(await store.today()),
    hold: async () => counter.holds(await required(store.holds).list()),
    menu: async () => counter.menu(await required(store.menu).read()),
    closing: async () => counter.closing(await required(store.closing).view(false)),
    shortages: async () => counter.shortages(await required(store.shortages).list()),
    ...organizationReports(store, staff),
    general: async () => org.general((await settings()).general),
    receipt: async () => org.receipt((await settings()).receipt),
    branding: async () => org.branding((await settings()).branding),
    ai: async () => org.ai(await currentAI()),
  }
  return reports[topic]()
}

function stockReports(live: () => ReturnType<Services['dashboard']['read']>) {
  return {
    dashboard: async () => stock.dashboard(await live()),
    batch: async () => stock.batch(await live()),
    transfers: async () => stock.transfers(await live()),
    expiry: async () => stock.expiry(await live()),
    waste: async () => stock.waste(await live()),
    purchases: async () => stock.purchases(await live()),
  }
}

function productionReports(store: Reads) {
  const documents = () => required(store.procurement).read()
  const bills = () => required(store.materialBills).read()
  return {
    recipe: async () => counter.recipes(await required(store.menu).read(), await required(store.recipes).list()),
    forecast: async () => production.forecast(await required(store.intelligence).latest()),
    materials: async () => production.materials(await required(store.inventory).read()),
    inventory: async () => production.inventory(await required(store.inventory).read()),
    calendar: async () => production.calendar(await required(store.planningCalendar).read()),
    payables: async () => {
      if (!store.materialBook) throw new ApiFailure('unavailable', 'The material book is unavailable on this counter.')
      return production.payables(await store.materialBook())
    },
    settlements: async () => production.settlements(await required(store.materialSettlements).read()),
    suppliers: async () => production.suppliers(await documents()),
    bills: async () => production.bills(await bills()),
    procurement: async () => production.procurement(await documents(), await bills()),
  }
}

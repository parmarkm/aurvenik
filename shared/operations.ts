import { permits, register, resolveOperation, route, type Access } from '../modules/operations/index'
import { activityPrompt } from './activity'
import { advicePrompt, mentionsAdvice } from './advice/prompt'
import { mentionsTransfer, transferOperation } from './transferPrompt'
import { batchAction, type BatchAction } from './batchAction'
import { browsePrompt } from './browsePrompt'
import { closingPrompt } from './closingPrompt'
import { companyPrompt, mentionsCompany } from './companyPrompt'
import { tradingBrandOperation } from './tradingBrandPrompt'
import { mentionsSite, sitePrompt } from './sitePrompt'
import { mentionsRegistration, registrationPrompt } from './registrationPrompt'
import { mappingPrompt, mentionsMapping } from './mappingPrompt'
import { bookPrompt, mentionsBooks } from './books/prompt'
import { profileOperation, mentionsProfile } from './profilePrompt'
import { cartPrompt, mentionsCartPrompt } from './cartPrompt'
import { counterPrompt } from './counterPrompt'
import { intelligencePrompt, mentionsIntelligence } from './intelligence/prompt'
import { dashboardPrompt } from './dashboard'
import { alertPrompt, mentionsAlert } from './planning/prompt'
import { pricePrompt } from './materialPrices'
import { procurementAccess, procurementPrompt } from './procurementPrompt'
import { materialPrompt, mentionsMaterialRequest } from './materialPrompt'
import { inventoryPrompt } from './inventory'
import { materialReceiptPrompt } from './materials'
import { menuStockPrompt } from './menuStockPrompt'
import { productReceivingPrompt, purchasePrompt } from './purchasePrompt'
import { packagingPrompt } from './packaging'
import { productionSchedulePrompt } from './productionSchedule'
import { mentionsProductionReview, productionPrompt } from './productionPrompt'
import { requestedRecipeYield } from './recipeYield'
import { settingsPrompt, sensitiveSettingsPrompt } from './settingsPrompt'
import { staffPrompt, privatePrompt } from './staffPrompt'
import { mentionsExpiredTransfer, stockPermission, stockPrompt } from './stockPrompt'

export { permits }

const movement: Record<BatchAction['action'], Access> = {
  dispatch: 'dispatch', receive: 'receive', request: 'receive', output: 'production', waste: 'shared',
}

const counter = [
  register('cart', cartPrompt, ({ action }) =>
    route('hold', action === 'list' ? 'read' : 'review', action === 'release' ? 'admin' : 'counter')),
  register('counter', counterPrompt, ({ task, action }) =>
    route(task, action === 'current' || action === 'list' ? 'read' : 'review')),
  register('browse', browsePrompt, ({ task }) => route(task, 'read')),
  register('closing', closingPrompt, ({ action }) => {
    const admin = ['cutoff', 'signer', 'settings', 'shortage'].includes(action)
    const read = ['current', 'previous', 'saved', 'refresh', 'settings', 'shortages'].includes(action)
    return route('closing', read ? 'read' : 'review', admin ? 'admin' : 'counter')
  }),
]

const intelligence = register('intelligence', intelligencePrompt, () => route('dashboard', 'read', 'production'))
const productionAdvice = register('productionAdvice', advicePrompt, () => route('batch', 'read', 'production'))

const stockOperation = register('stock', stockPrompt, intent =>
  route('batch', intent.action === 'pending' ? 'read' : 'review', stockPermission(intent)))

const production = [
  register('receiving', productReceivingPrompt, () => route('batch', 'read', 'receive')),
  register('purchase', purchasePrompt, () => route('batch', 'review', 'receive')),
  register('dashboard', dashboardPrompt, () => route('dashboard', 'read')),
  register('transfer', batchAction, ({ action }) => route('batch', 'review', movement[action])),
  stockOperation,
  register('schedule', productionSchedulePrompt, () => route('batch', 'review', 'production')),
  register('production', productionPrompt, ({ action }) =>
    action === 'label' ? route('batch', 'manual') : route('batch', 'review', 'production')),
  register('alerts', alertPrompt, intent => route('inventory', intent.indent ? 'review' : 'read')),
  register('prices', pricePrompt, () => route('inventory', 'read')),
  register('procurement', procurementPrompt, intent => {
    const read = ['suppliers', 'show', 'purchasing'].includes(intent.action)
    const manual = intent.action === 'document' || intent.action === 'print'
    return route('inventory', read ? 'read' : manual ? 'manual' : 'review', procurementAccess(intent))
  }),
  register('materials', materialPrompt, intent => {
    const review = intent.action === 'receive' || intent.action === 'issue' || intent.action === 'add' || intent.action === 'edit'
    if (intent.action !== 'bills') return route('inventory', review ? 'review' : 'read')
    if (intent.target.action === 'return') return route('inventory', 'review', 'reviewStock')
    if (intent.target.action === 'payment' || intent.target.action === 'credit') return route('inventory', 'review', 'admin')
    return route('inventory', intent.target.action === 'new' ? 'review' : intent.target.action === 'print' ? 'manual' : 'read')
  }),
  register('receipt', materialReceiptPrompt, () => route('materials', 'review')),
  register('inventory', inventoryPrompt, ({ action }) => {
    const decision = action === 'approve' || action === 'reject'
    return route('inventory', action === 'show' ? 'read' : 'review', decision ? 'reviewStock' : 'production')
  }),
  register('packaging', packagingPrompt, () => route('recipe', 'review')),
  register('yield', requestedRecipeYield, () => route('recipe', 'review')),
]

const books = register('books', bookPrompt, ({ action }) => route('books', ['chart', 'periods', 'history', 'entries', 'trial'].includes(action) ? 'read' : 'review'))
const profile = register('profile', profileOperation, ({ read }) => route('general', read ? 'read' : 'review'))
const registration = register('company.recordRegistration', registrationPrompt, () => route('general', 'review'))

const configuration = [
  register('company.create', companyPrompt, () => route('general', 'review')),
  register('company.addSite', sitePrompt, () => route('general', 'review')),
  register('company', mappingPrompt, () => route('general', 'read')),
  register('company', tradingBrandOperation, ({ action }) => route('general', action === 'linkBrand' ? 'review' : 'read')),
  register('activity', activityPrompt, () => route('activity', 'read')),
  register('menuStock', menuStockPrompt, () => route('menu', 'review')),
  register('settings', settingsPrompt, ({ task, action }) => {
    if (action === 'uploadLogo' || task === 'ai') return route(task, 'manual')
    return route(task, action === 'open' || action === 'preview' ? 'read' : 'review')
  }),
  register('staff', staffPrompt, ({ action }) => route('staff', action === 'open' ? 'read' : 'review')),
]

const handlers = [...configuration, ...production, ...counter]

export function localOperation(text: string) {
  const proposal = books(text) ?? profile(text)
  if (proposal) return proposal
  if (mentionsRegistration(text)) return registration(text)
  if (mentionsIntelligence(text)) return intelligence(text)
  if (mentionsAdvice(text)) return productionAdvice(text)
  const shipment = transferOperation(text)
  if (shipment) return shipment
  if (mentionsExpiredTransfer(text)) return stockOperation(text)
  return resolveOperation(handlers, text)
}

// Do not offer a partially understood local operation to an unrelated model tool.
export function localOnly(text: string) {
  return /\b(?:suppliers?|indents?|quotations?|quotes?|procurement|purchasing|purchase orders?|po|price (?:of|history|movement|chart|graph|trend)|prices for)\b/i.test(text)
    || /\b(?:read|scan|import|receive) (?:an? )?invoices?\b/i.test(text)
    || mentionsBooks(text) || mentionsProfile(text) || mentionsCompany(text) || mentionsSite(text) || mentionsRegistration(text) || mentionsMapping(text)
    || mentionsIntelligence(text) || mentionsAdvice(text)
    || mentionsAlert(text) || mentionsMaterialRequest(text) || mentionsTransfer(text) || mentionsProductionReview(text) || mentionsCartPrompt(text) || privatePrompt(text) || sensitiveSettingsPrompt(text) || mentionsExpiredTransfer(text)
    || /\b(?:activity|audit)\b/i.test(text)
    || /\b(?:signer|cutoff|counted cash|(?:bakery|outlet) count for batch|night close|saved close|inventory|packaging|approve|reject)\b/i.test(text)
    || /\b(?:stock rule|edit (?:barcode|item)|receive (?:purchase|(?:resale )?products?)|receive\b.*\b(?:barcode|of item))\b/i.test(text)
    || /\bshortages?(?:\b|(?=[\d_]))/i.test(text)
    || /\b(?:scan|add|barcode)\b.*\bp\d+\b/i.test(text)
}

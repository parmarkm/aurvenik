import { membership } from './membership'
import { pricing } from './pricing'
import { pickups } from './pickups'
import { preorderSettings } from './preorderSettings'
import { upiSandbox } from './upiSandbox'
import { resolveOperation } from '../../modules/operations/index'
import { workforce } from './workforce'
import { tax } from './tax'
import { paymentSettings } from './paymentSettings'
import { demandDrafts } from './demandDrafts'
import { saleReturns } from './returns'
import { refunds } from './refunds'
import { advances } from './advances'
import { billing } from './billing'
import { books } from './books'
import { payables } from './payables'
import { company } from './company'
import { profile } from './profile'
import { settings } from './settings'
import { menu } from './menu'
import { staff } from './staff'
import { dashboard } from './dashboard'
import { kitchen } from './kitchen'
import { production } from './production'
import { transfers } from './transfers'
import { inventory } from './inventory'
import { supply } from './supply'
import { planning } from './planning'
import { procurement } from './procurement'
import { recipes } from './recipes'
import { trials } from './trials'
import { otp } from './otp'
import { customers } from './customers'
import { counter } from './counter'
import { closing } from './closing'
import { examples, type ActionPack } from './contract'

export { workspaces, type PromptExample, type ActionPack } from './contract'

// Only this composition point knows which owners are installed. Priority
// handlers run before ordinary routes. Order resolves deliberate overlaps.
export const actionPacks: readonly ActionPack[] = [
  membership, pickups, preorderSettings, otp, upiSandbox, paymentSettings, demandDrafts, saleReturns, refunds, advances, billing, customers, tax, books, payables, profile, procurement, pricing, company, dashboard, kitchen, production, transfers, menu,
  settings, staff, workforce, planning, inventory, supply, recipes, trials, counter, closing,
]

const priority = actionPacks.flatMap(pack => pack.priority ?? [])
const handlers = actionPacks.flatMap(pack => pack.routes)
const guards = [
  ...priority.flatMap(({ claim }) => claim ? [claim] : []),
  ...actionPacks.flatMap(pack => pack.localOnly),
]

export function localOperation(text: string) {
  for (const { claim, resolve } of priority) {
    if (claim) {
      if (claim(text)) return resolve(text)
    } else {
      const operation = resolve(text)
      if (operation) return operation
    }
  }
  return resolveOperation(handlers, text)
}

export function localOnly(text: string) {
  return guards.some(match => match(text))
}

export function actionCatalogue(now: number) {
  return actionPacks.flatMap(pack => [...examples(pack, 'local', now), ...examples(pack, 'model', now)])
}

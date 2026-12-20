import { activityNames, states } from '../../shared/siteOptions'
import type { TaxBook } from '../../shared/tax'

export const flows = { sale: 'Sale', purchase: 'Purchase', transfer: 'Transfer' }
export const supplies = { goods: 'Goods', restaurant: 'Restaurant service' }
export const treatments = { taxable: 'Taxable', exempt: 'Exempt', nil: 'Nil-rated', 'non-gst': 'Non-GST' }

export function siteChoices(sites: TaxBook['sites']) {
  return Object.fromEntries(sites.map(s => [s.id, s.code + ' · ' + states[s.stateCode]]))
}

export function activityChoices(site?: TaxBook['sites'][number]) {
  return Object.fromEntries((site?.activities ?? []).map(a => [a, activityNames[a]]))
}

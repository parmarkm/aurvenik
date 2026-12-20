import { CompanyError } from '../company'
import type { Levy, TaxDocument, TaxLine } from './types'

// Union territories with their own GST legislation use the SGST column.
const unionTerritories = new Set(['04', '26', '31', '35', '38'])

export function jurisdiction(supplierState: string, placeState: string): Levy {
  if (supplierState !== placeState) return 'igst'
  return unionTerritories.has(placeState) ? 'utgst' : 'sgst'
}

function place(document: TaxDocument, line: TaxLine) {
  if (line.supply === 'restaurant') {
    if (line.place !== 'performance') throw new CompanyError('Enter where the restaurant service was performed.', 400)
    return { placeState: line.placeState, reason: 'Restaurant service at the place of performance.' }
  }
  if (line.place === 'performance') throw new CompanyError('Choose delivery or handover for goods.', 400)
  if (!document.shipFrom) throw new CompanyError('Enter the dispatch location for goods.', 400)

  if (line.place === 'handover' && line.placeState !== document.shipFrom) {
    throw new CompanyError('Goods without movement must be handed over in the state where they are held.', 400)
  }

  // Delivery facts still belong on the record when the reviewed unregistered
  // buyer convention overrides the normal place of supply.
  if (document.buyer === 'address') {
    return { placeState: document.recipientState, reason: 'Unregistered buyer with a recorded invoice address.' }
  }
  if (document.buyer === 'no-address') {
    return { placeState: document.supplierState, reason: 'Unregistered buyer with no invoice address. Use supplier location.' }
  }
  const reason = line.place === 'delivery' ? 'Movement ends at delivery.' : 'Goods at handover without movement.'
  return { placeState: line.placeState, reason }
}

export function supplyPlace(document: TaxDocument, line: TaxLine) {
  const fact = place(document, line)
  return { ...fact, levy: jurisdiction(document.supplierState, fact.placeState) }
}

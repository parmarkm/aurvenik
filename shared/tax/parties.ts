import { CompanyError } from '../company'
import { registrationMatchesState } from '../registration'
import { states } from '../siteOptions'
import type { Site } from '../site'
import type { TaxBook, TaxDocument } from './types'

function registered(book: TaxBook, siteId: string, date: string) {
  const site = book.sites.find(row => row.id === siteId && row.companyId === book.company?.id)
  if (!site || !Object.hasOwn(states, site.stateCode)) throw new CompanyError('Choose an operating site for this company.', 400)
  const matches = book.registrations.filter(row => row.siteId === siteId && row.from <= date && row.through >= date)
  const registration = matches[0]
  if (matches.length !== 1 || registration.status !== 'registered' || !registrationMatchesState(registration, site.stateCode)) {
    throw new CompanyError('Review the site GST registration for the document date.', 400)
  }
  return { site, registration }
}

function external(site: Site, doc: TaxDocument) {
  if (doc.destinationId || doc.valuation) throw new CompanyError('Only transfers use a destination site or valuation.', 400)
  if (doc.flow === 'purchase') {
    if (!doc.counterparty) throw new CompanyError('Identify the supplier for a purchase.', 400)
    if (doc.recipientState !== site.stateCode) throw new CompanyError('Use the receiving site as the purchase recipient.', 400)
  }
  if (doc.buyer === 'no-address') {
    if (doc.recipientState) throw new CompanyError('Review the conflicting invoice address information.', 400)
  } else if (!doc.recipientState) throw new CompanyError('Choose the recipient state or invoice address state.', 400)
}

function transfer(doc: TaxDocument, origin: Site, destination: Site) {
  if (origin.id === destination.id) throw new CompanyError('Choose a different receiving site.', 400)
  if (doc.shipFrom !== origin.stateCode || doc.recipientState !== destination.stateCode) {
    throw new CompanyError('Check dispatch and receiving states against both transfer sites.', 400)
  }
  for (const line of doc.lines) {
    if (line.supply !== 'goods' || line.place !== 'delivery' || line.placeState !== destination.stateCode) {
      throw new CompanyError('Enter goods delivered to the receiving site for a transfer.', 400)
    }
    if (line.discount || line.inclusive) throw new CompanyError('Use an exclusive transfer value with no discount.', 400)
    if (line.actual) throw new CompanyError('Enter supplier tax components on purchases only.', 400)
  }
}

export function parties(book: TaxBook, doc: TaxDocument) {
  if (!book.company) throw new CompanyError('Record the legal company first.', 400)
  const origin = registered(book, doc.siteId, doc.date)
  const { site, registration } = origin
  if (!site.activities.includes(doc.activity)) throw new CompanyError('Choose an activity at this site.', 400)
  for (const line of doc.lines) {
    if (line.activity && (doc.flow !== 'sale' || !site.activities.includes(line.activity))) {
      throw new CompanyError('A line activity must belong to the selling site and is only available on a sale.', 400)
    }
  }
  if (doc.flow !== 'purchase' && doc.supplierState !== site.stateCode) {
    throw new CompanyError('Use the supplying site’s state as the supplier location.', 400)
  }
  if (doc.flow !== 'sale' && doc.buyer !== 'registered') throw new CompanyError('Review the recipient registration.', 400)
  if (doc.flow !== 'transfer') {
    external(site, doc)
    return { ...origin, movement: false }
  }
  const { site: destination, registration: receiving } = registered(book, doc.destinationId, doc.date)
  transfer(doc, site, destination)
  const movement = receiving.gstin === registration.gstin
  if (!movement && !doc.valuation) throw new CompanyError('Record a valuation basis for a distinct registration transfer.', 400)
  return { ...origin, destination, receiving, movement }
}

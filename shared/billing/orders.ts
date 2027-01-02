import type { TaxDocument, TaxLine } from '../tax'
import { check, type BillLine, type BillOrder } from './schema'
import type { BillingContext } from './types'

function identity(order: BillOrder, booking: boolean) {
  const { buyer, consent, settlement, market } = order
  check(!!buyer === !!consent, 'Confirm permission for the named buyer or remove buyer details.')
  if (booking || settlement === 'credit' || market === 'wholesale') {
    check(buyer, 'Identify the consenting buyer for a pre-order, wholesale or credit sale.')
  }
}

function saleSource(ctx: BillingContext, order: BillOrder, booking: boolean) {
  if (!order.receipt) return
  const receipt = ctx.receipt
  check(!booking && order.settlement === 'cash', 'Only issue a paid document for a counter receipt.')
  check(receipt && receipt.number === order.receipt, 'Load the correct counter receipt.')
  check(!receipt.membership || order.market === 'retail', 'Keep a member counter receipt in the retail market.')
  check(!ctx.entries.some(entry => entry.receipt === order.receipt), 'This counter sale is already billed.')
  const channel = receipt.service === 'Dine in' ? 'dine-in' : 'takeaway'
  check(order.channel === channel, 'Keep the service recorded on the counter receipt.')
  check(receipt.lines.length === order.lines.length, 'Include every item on the counter receipt.')
  return receipt
}

function itemValue(ctx: BillingContext, line: BillLine, receipt: BillingContext['receipt']) {
  if (receipt) {
    const source = receipt.lines.find(item => item.productId === line.productId)
    check(source && line.quantity === source.quantity && line.discount === (source.discount ?? 0) && line.inclusive,
      'Preserve the original receipt items, quantities, discounts and inclusive amounts.')
    return source
  }
  const product = ctx.menu.products.find(item => item.id === line.productId)
  check(product?.active, 'Review the selected items against the current menu.')
  return product
}

function supplyFacts(order: BillOrder, line: BillLine, state: string) {
  check((order.market === 'wholesale') === (line.activity === 'wholesale'),
    'Match the wholesale activity and market on each line.')
  if (line.supply === 'restaurant') {
    check(line.place === 'performance', 'Identify the place of performance for restaurant service.')
    return
  }
  check(line.place !== 'performance', 'Choose delivery or handover for goods.')
  if (line.place === 'handover') check(line.placeState === state, 'Hand over goods in their dispatch state.')
  if (order.channel === 'phone') return
  const delivery = ['delivery', 'zomato', 'swiggy'].includes(order.channel)
  check(delivery === (line.place === 'delivery'), 'Review goods delivery or handover against the order channel.')
}

function lines(ctx: BillingContext, order: BillOrder, state: string, booking: boolean) {
  const receipt = saleSource(ctx, order, booking)
  check(new Set(order.lines.map(l => l.productId)).size === order.lines.length, 'Include each item once.')
  return order.lines.map((line): TaxLine => {
    supplyFacts(order, line, state)
    const { name, price } = itemValue(ctx, line, receipt)
    const { activity, supply, quantity, discount, inclusive, place, placeState } = line
    const amount = price * quantity
    check(Number.isSafeInteger(amount) && amount > discount, 'Keep the discount below the line amount.')
    return { item: name, activity, supply, amount, discount, inclusive, place, placeState }
  })
}

export function saleFacts(ctx: BillingContext, order: BillOrder, booking = false): TaxDocument {
  identity(order, booking)
  const { buyer, siteId } = order
  const site = ctx.tax.sites.find(s => s.id === siteId && s.companyId === ctx.books.company?.id)
  check(site && (!ctx.outletId || ctx.outletId === site.id), 'Choose the selling outlet for this order.')
  check(order.lines.every(l => site.activities.includes(l.activity)), 'Choose an activity of the selling site.')
  return {
    flow: 'sale', siteId, activity: order.lines[0].activity, date: ctx.today, reference: 'Billing review',
    counterparty: buyer?.name ?? '', recipientState: buyer?.state ?? '',
    buyer: buyer?.gstin ? 'registered' : buyer ? 'address' : 'no-address',
    supplierState: site.stateCode, shipFrom: site.stateCode, destinationId: '', valuation: '',
    roundRupee: false, lines: lines(ctx, order, site.stateCode, booking),
  }
}

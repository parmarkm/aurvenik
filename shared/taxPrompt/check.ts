import type { Flow, TaxLine } from '../tax'
import { states } from '../siteOptions'
import { taxUnits } from '../tax/decimal'
import { activity, itemReference, validDate, type TaxIntent } from './fields'

// Require the price basis and place explicitly. An item reference never sets a
// rate. The purchase form leaves actual supplier components blank for review.
function lineRequest(text: string): TaxLine | undefined {
  const money = /^(.+?) (?:₹|inr |rs\.? ?)([\d.]+) (inclusive|exclusive)(?: discount (?:₹|inr |rs\.? ?)([\d.]+))? (.+)$/i.exec(text)
  if (!money || !itemReference(money[1])) return
  const amount = taxUnits(money[2])
  const discount = taxUnits(money[4] ?? '0')
  if (!amount || discount === undefined || discount > amount) return
  const facts = /^(goods delivery|goods handover|restaurant performance) (\d{2})(?: activity (\S+))?$/i.exec(money[5])
  if (!facts || !Object.hasOwn(states, facts[2])) return
  const scope = facts[3] && activity(facts[3])
  if (facts[3] && !scope) return
  const common = { item: money[1], amount, discount, inclusive: money[3].toLowerCase() === 'inclusive',
    ...(scope ? { activity: scope } : {}) }
  const placeState = facts[2]
  const method = facts[1].toLowerCase()
  if (method === 'restaurant performance') return { ...common, supply: 'restaurant', place: 'performance', placeState }
  const place = method === 'goods delivery' ? 'delivery' : 'handover'
  return { ...common, supply: 'goods', place, placeState }
}

function parseLines(text: string) {
  const lines: TaxLine[] = []
  for (const part of text.split(' + ')) {
    const line = lineRequest(part)
    if (!line) return
    lines.push(line)
  }
  return lines
}

function transfer(text: string): TaxIntent | undefined {
  const match = /^from ([a-z0-9-]{2,12}) to ([a-z0-9-]{2,12}) on ([\d-]+)$/i.exec(text)
  if (!match || !validDate(match[3])) return
  const siteCode = match[1].toUpperCase()
  const destinationCode = match[2].toUpperCase()
  if (siteCode !== destinationCode) return {
    action: 'check', siteCode, destinationCode, document: { flow: 'transfer', date: match[3] },
  }
}

export function checkRequest(text: string): TaxIntent | undefined {
  const match = /^(?:check|preview|calculate|assess) (sale|purchase|transfer) (?:gst|tax)(?: (.+))?$/i.exec(text)
    ?? /^(?:check|preview|calculate|assess) (?:gst|tax) (?:for|on) (?:a )?(sale|purchase|transfer)(?: (.+))?$/i.exec(text)
  if (!match) return
  const flow = match[1].toLowerCase() as Flow
  if (!match[2]) return { action: 'check', document: { flow } }
  if (flow === 'transfer') return transfer(match[2])
  const parts = /^at ([a-z0-9-]{2,12}) (\S+) on ([\d-]+)(?: for (.+))?$/i.exec(match[2])
  if (!parts || !validDate(parts[3])) return
  const scope = activity(parts[2])
  if (!scope) return
  const siteCode = parts[1].toUpperCase()
  const document = { flow, activity: scope, date: parts[3] }
  if (!parts[4]) return { action: 'check', siteCode, document }
  const lines = parseLines(parts[4])
  if (lines && (flow === 'sale' || !lines.some(line => line.activity))) {
    return { action: 'check', siteCode, document: { ...document, lines } }
  }
}

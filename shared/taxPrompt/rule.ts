import type { Flow, RuleDraft } from '../tax'
import { taxUnits } from '../tax/decimal'
import { activity, itemReference, validDate, type TaxIntent } from './fields'

type Rate = Pick<RuleDraft, 'treatment' | 'gstBps'>

function treatment(text: string): Rate | undefined {
  const value = text.toLowerCase()
  if (value === 'exempt' || value === 'non-gst' || value === 'nil') return { treatment: value, gstBps: 0 }
  if (value === 'nil-rated') return { treatment: 'nil', gstBps: 0 }
  if (!value.endsWith('%')) return
  const gstBps = taxUnits(value.slice(0, -1))
  if (gstBps && gstBps <= 10_000) return { treatment: 'taxable', gstBps }
}

// Replacement selects an existing revision. The operator must review the prior
// facts and supply fresh evidence before a new version can be approved.
function replacement(text: string): TaxIntent | undefined {
  const match = /^replace (?:gst|tax) rule #?([1-9]\d{0,8})(?: from ([\d-]+)(?: at (\S+))?)?$/i.exec(text)
  if (!match) return
  const number = Number(match[1])
  if (!match[2]) return { action: 'replace', number }
  if (!validDate(match[2])) return
  const from = match[2]
  if (!match[3]) return { action: 'replace', number, rule: { from } }
  const rate = treatment(match[3])
  if (!rate) return
  const adjustments = rate.treatment === 'taxable' ? {} : { reverse: false, cessBps: 0 }
  return { action: 'replace', number, rule: { from, ...rate, ...adjustments } }
}

function classification(text: string): Partial<RuleDraft> | undefined {
  const match = /^(HSN|restaurant SAC) (\d{4,8}) (?:at )?(\S+)(?: (?:plus )?cess ([\d.]+)%)?( reverse charge)?$/i.exec(text)
  if (!match) return
  const supply = match[1].toLowerCase() === 'hsn' ? 'goods' : 'restaurant'
  const code = match[2]
  if (![4, 6, 8].includes(code.length) || (supply === 'restaurant' && code.length !== 6)) return
  const rate = treatment(match[3])
  if (!rate || (rate.treatment !== 'taxable' && (match[4] || match[5]))) return
  const cessBps = taxUnits(match[4] ?? '0')
  if (cessBps === undefined || cessBps > 10_000) return
  return { supply, code, ...rate, cessBps, reverse: Boolean(match[5]) }
}

export function ruleRequest(text: string): TaxIntent | undefined {
  if (/^replace /i.test(text)) return replacement(text)
  const start = /^(?:add|create|draft) (?:a )?(?:new )?(?:(sale|purchase|transfer) )?(?:gst|tax) rule(?: for (.+))?$/i.exec(text)
  if (!start) return
  const flow = start[1]?.toLowerCase() as Flow | undefined
  if (!start[2]) return flow ? { action: 'add', rule: { flow } } : { action: 'add' }
  const parts = /^(.+?) at ([a-z0-9-]{2,12}) (\S+) (.+) from ([\d-]+) (?:through|to) ([\d-]+)$/i.exec(start[2])
  if (!parts || !itemReference(parts[1])) return
  const [, item, siteCode, use, kind, from, through] = parts
  const scope = activity(use)
  const fields = classification(kind)
  if (!scope || !fields || !validDate(from) || !validDate(through) || from > through) return
  if (flow === 'transfer' && fields.supply === 'restaurant') return
  const rule = { item, activity: scope, ...fields, from, through, ...(flow ? { flow } : {}) }
  return { action: 'add', siteCode: siteCode.toUpperCase(), rule }
}

import { materialCodeSchema } from './materialCatalog'
import { siteInputSchema } from './site'
import { privatePrompt } from './staffPrompt'
import { parseQuantity } from './supply'

export type SupplyIntent = {
  action: 'stock' | 'spec' | 'delivery' | 'invoice' | 'issue' | 'reconcile' | 'file' | 'pick'
  code?: string
  quantity?: string
  reference?: string
  invoiceNumber?: string
  trial?: string
  runId?: string
  site?: string
}

// Keep malformed delivery requests out of the older quick-receipt parser.
// A delivery reference must never become part of a material name.
export function mentionsSupply(value: string) {
  const text = value.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[\s_.-]+/g, ' ').trim().replace(/^please /i, '')
  return /^receive\b.*\bdeliver(?:y|ies)\b/i.test(text)
    || /^record (?:a |an unbilled )?delivery\b/i.test(text)
    || /^(?:issue .+ for|reconcile|close) (?:a )?trial(?:s?\b|(?=\d))/i.test(text)
    || /^(?:match|link)\b.*\binvoices?\b/i.test(text)
    || /^(?:show|view|open|set|edit|calculate|estimate) (?:site stock|gross pick|purchase defaults?|(?:delivery|invoice) evidence)\b/i.test(text)
}

function item(value: string) {
  const match = /^(?:(\d+(?:\.\d+)? *(?:kg|mg|g|pcs|pieces?|units?)) of )?(\S+)$/i.exec(value)
  if (!match) return
  const code = materialCodeSchema.safeParse(match[2])
  if (!code.success) return
  if (!match[1]) return { code: code.data }
  const quantity = match[1].toLowerCase()
  if (!parseQuantity(quantity, quantity.endsWith('g') ? 'ingredient' : 'packaging')) return
  return { code: code.data, quantity }
}

function itemAction(name: string) {
  if (/^(?:show|view|open) site stock$/i.test(name)) return 'stock'
  if (/^(?:set|edit|show) purchase defaults$/i.test(name)) return 'spec'
  if (/^(?:show|calculate|estimate) gross pick$/i.test(name)) return 'pick'
}

function byCode(text: string): SupplyIntent | undefined {
  const [name, value, extra] = text.split(/ for /i)
  if (extra !== undefined) return
  const action = itemAction(name)
  if (!action) return
  if (!value) return { action }
  const material = item(value)
  if (material && (!material.quantity || action === 'pick')) return { action, ...material }
}

function delivery(text: string): SupplyIntent | undefined {
  const request = /^(?:receive (?:a |an unbilled |(.+?) (?:as )?)?|record (?:a |an unbilled )?)delivery(?: (\S+))?$/i.exec(text)
  if (!request) return
  const fields = request[1] ? item(request[1]) : {}
  if (fields) return { action: 'delivery', ...fields, ...(request[2] && { reference: request[2] }) }
}

function invoice(text: string): SupplyIntent | undefined {
  const request = /^match (?:a )?(?:supplier )?invoice(?: (\S+))?(?: to delivery (\S+))?$/i.exec(text)
  if (!request) return
  return {
    action: 'invoice',
    ...(request[1] && { invoiceNumber: request[1] }),
    ...(request[2] && { reference: request[2] }),
  }
}

function evidence(text: string): SupplyIntent | undefined {
  const request = /^(?:show|open|view) (delivery|invoice) evidence(?: (\S+))?$/i.exec(text)
  if (!request) return
  if (!request[2]) return { action: 'file' }
  const field = request[1].toLowerCase() === 'invoice' ? 'invoiceNumber' : 'reference'
  return { action: 'file', [field]: request[2] }
}

function trial(text: string): SupplyIntent | undefined {
  const close = /^reconcile (?:a )?trial(?: (\S+))?$/i.exec(text)
  if (close) return { action: 'reconcile', ...(close[1] && { trial: close[1] }) }
  const issue = /^issue (.+) for (?:a )?trial(?: (\S+))?$/i.exec(text)
  if (!issue) return
  const fields = /^materials?$/i.test(issue[1]) ? {} : item(issue[1])
  if (fields) return { action: 'issue', ...fields, ...(issue[2] && { trial: issue[2] }) }
}

function identifier(value?: string) {
  return !value || (/^[a-z0-9][a-z0-9._/-]{0,63}$/i.test(value) &&
    !/^(?:to|at|and|then|also|for|save|post|confirm|approve|cancel)$/i.test(value))
}

export function supplyPrompt(value: string): SupplyIntent | undefined {
  if (value.length > 500 || /[;\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value) || privatePrompt(value)) return
  const request = value.trim().replace(/ +/g, ' ').replace(/^please /i, '').replace(/[?]$/, '')
  const [text, location, extra] = request.split(/ at /i)
  if (extra !== undefined) return
  const intent = byCode(text) ?? delivery(text) ?? invoice(text) ?? evidence(text) ?? trial(text)
  if (!intent || ![intent.reference, intent.invoiceNumber, intent.trial].every(identifier)) return
  if (location === undefined) return intent
  const site = siteInputSchema.shape.code.safeParse(location)
  if (site.success) return { ...intent, site: site.data }
}

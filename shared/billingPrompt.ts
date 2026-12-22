import { parsePaise } from './books/posting'
import { privatePrompt } from './staffPrompt'

export type BillingIntent = {
  pos?: 'configure' | 'pause' | 'status'
  action: 'overview' | 'preorders' | 'setup' | 'issue' | 'receipt' | 'preorder' | 'fulfil' | 'cancel'
    | 'credit' | 'debit' | 'reprint' | 'receivables'
  market?: 'retail' | 'wholesale'
  receipt?: number
  revision?: number
  product?: string
  quantity?: number
  line?: number
  amount?: number
}

// Incomplete instructions, private buyer details and unsupported writes stay
// local too. A plain POS reprint by receipt number keeps its original handler.
export function mentionsBilling(value: string) {
  const text = value.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[\s_.-]+/g, ' ')
  return /\b(?:billing|receivables?|wholesale|pre ?orders?|buyer|sales register|bill of supply|tax invoice|retail invoice)\b/i.test(text)
    || /\b(?:prepare|create|issue|send|share|generate)\b.*\binvoices?\b/i.test(text)
    || /\b(?:bill (?:a )?receipt|invoice for receipt|invoice B\d|customer invoice|sales invoice)\b/i.test(text)
}

function order(text: string): BillingIntent | undefined {
  const match = /^(?:prepare|create|start|new) (?:(?:a|an|this|the) )?(?:(retail|wholesale) )?(invoice|tax invoice|sale|bill of supply|pre[ -]?order)(?: for ([1-9]\d?) ([\p{L}\p{N}][\p{L}\p{M}\p{N} ’'&()-]{0,63}))?$/iu.exec(text)
  if (!match) return
  const [, market, kind, quantity, product] = match
  if (product && /\b(?:and|then|approve|save|confirm|issue|buyer|email|gstin|phone|submit|send|pay|discount|line|for)\b|\d{6}/i.test(product)) return
  return {
    action: /^pre/i.test(kind) ? 'preorder' : 'issue',
    ...(market && { market: market.toLowerCase() === 'wholesale' ? 'wholesale' : 'retail' }),
    ...(product && { product, quantity: Number(quantity) }),
  }
}

function note(text: string): BillingIntent | undefined {
  const match = /^prepare (?:a )?(credit|debit) note for (?:billing document |invoice b)#?([1-9]\d{0,7})(?: line ([1-9]\d?)(?: amount ₹?(\d+(?:\.\d{1,2})?))?)?$/i.exec(text)
  if (!match) return
  const [, kind, ref, line, raw] = match
  const amount = raw && parsePaise(raw)
  if ((raw && !amount) || Number(line) > 30) return
  return {
    action: kind.toLowerCase() === 'credit' ? 'credit' : 'debit', revision: Number(ref),
    ...(line && { line: Number(line) }), ...(amount && { amount }),
  }
}

function select(text: string): BillingIntent | undefined {
  const bill = /^(?:bill|prepare (?:an? )?(?:tax )?invoice for) receipt #?([1-9]\d{0,7})$/i.exec(text)
  if (bill) return { action: 'receipt', receipt: Number(bill[1]) }
  const source = /^(fulfil|fulfill|cancel) pre[ -]?order [b#]?([1-9]\d{0,7})$/i.exec(text)
  if (source) return { action: /^c/i.test(source[1]) ? 'cancel' : 'fulfil', revision: Number(source[2]) }
  const print = /^(?:open|show|reprint|print) (?:billing document [b#]?|invoice b)([1-9]\d{0,7})$/i.exec(text)
  if (print) return { action: 'reprint', revision: Number(print[1]) }
}

export function billingPrompt(value: string): BillingIntent | undefined {
  if (value.length > 300 || privatePrompt(value) || /[;\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value)) return
  const text = value.trim().replace(/ +/g, ' ').replace(/^please /i, '').replace(/[?.!]$/, '')
  if (/^(?:show|view|open) (?:sales and billing|billing|sales register)$/i.test(text)) return { action: 'overview' }
  if (/^(?:configure|set up|review) billing(?: terms| accounts)?$/i.test(text)) return { action: 'setup' }
  if (/^(?:show|review|open|view) (?:(?:customer|accounts) )?receivables$/i.test(text)) return { action: 'receivables' }
  if (/^(?:show|open|view) (?:open )?pre[ -]?orders$/i.test(text)) return { action: 'preorders' }
  if (/^(?:show|open|view) unbilled counter receipts$/i.test(text)) return { action: 'receipt' }
  if (/^(?:configure|set up|review|enable) (?:automatic|pos) billing$/i.test(text)) return { action: 'setup', pos: 'configure' }
  if (/^(?:pause|disable) (?:automatic|pos) billing$/i.test(text)) return { action: 'setup', pos: 'pause' }
  if (/^(?:open|show|view) (?:automatic|pos) billing(?: status)?$/i.test(text)) return { action: 'setup', pos: 'status' }
  return select(text) ?? note(text) ?? order(text)
}

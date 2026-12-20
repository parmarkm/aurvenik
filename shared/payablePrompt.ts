import { z } from 'zod'
import { parsePaise } from './books/posting'
import { privatePrompt } from './staffPrompt'

export type PayableIntent = {
  action: 'overview' | 'statement' | 'unbilled' | 'itc' | 'history' | 'setup' | 'accrue' | 'postBill'
    | 'payment' | 'advance' | 'applyAdvance' | 'credit' | 'debit' | 'return'
    | 'reviewITC' | 'claimITC' | 'reverseITC' | 'reclaimITC'
  supplier?: string
  currentSupplier?: boolean
  invoiceNumber?: string
  line?: number
  reference?: string
  paise?: number
  date?: string
}

// Keep incomplete or unsupported private requests on this installation, including
// when someone submits them directly to a model-backed proposal endpoint.
export function mentionsPayable(value: string) {
  const text = value.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[\s_.-]+/g, ' ')
  return /\b(?:payables?|owe|owed|unbilled|accru(?:e|ed|als?|ing)|advances?|i ?t ?c|i ?m ?s|g ?s ?t ?r ?2 ?b)\b/i.test(text)
    || /\b(?:supplier (?:statements?|payments?|invoices?)|input (?:tax )?credit|(?:credit|debit) notes?)\b/i.test(text)
    || /\b(?:payments?|pay|return(?: goods)?|post|settle)\b.*\binvoices?\b/i.test(text)
}

function supplier(name: string): Pick<PayableIntent, 'supplier' | 'currentSupplier'> | undefined {
  if (/^this supplier$/i.test(name)) return { currentSupplier: true }
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .&'’()-]{0,119}$/u.test(name)) return
  if (/\b(?:on|from|amount|and|also|then|line|invoice|approve|confirm|post|pay|save|claim|submit|now|send|execute)\b/i.test(name)) return
  return { supplier: name }
}

function statement(text: string): PayableIntent | undefined {
  const match = /^how much do we owe (.+?)(?: and how much (?:tax|itc) is pending)?$/i.exec(text)
    ?? /^(?:show|open|view) supplier statement for (.+)$/i.exec(text)
  if (!match) return
  const selection = supplier(match[1])
  if (selection) return { action: 'statement', ...selection }
}

function report(text: string): PayableIntent | undefined {
  if (/^open (?:accounts payable|payables)$/i.test(text)) return { action: 'overview' }
  if (/^how much do we owe(?: (?:our )?suppliers)?$/i.test(text)) return { action: 'overview' }
  if (/^how much (?:input tax(?: credit)?|itc|tax) is pending$/i.test(text)) return { action: 'itc' }
  const match = /^(?:show|open|view) (?:the )?(.+?)(?: for (.+))?$/i.exec(text)
  if (!match) return
  const [, subject, name] = match
  const filter = name ? supplier(name) : {}
  if (!filter) return
  if (/^(?:supplier payables|payables (?:and|&) itc)$/i.test(subject)) return { action: 'overview', ...filter }
  if (/^unbilled (?:deliveries|receipts)$/i.test(subject)) return { action: 'unbilled', ...filter }
  if (/^(?:pending itc|itc|input tax credit|itc exceptions)$/i.test(subject)) return { action: 'itc', ...filter }
  if (/^payables history$/i.test(subject)) return { action: 'history', ...filter }
}

function identifier(value: string) {
  return /^[a-z0-9][a-z0-9._/-]{0,63}$/i.test(value) &&
    !/^(?:to|at|and|then|also|for|save|post|confirm|approve|cancel|from|line|on|amount|now|all)$/i.test(value)
}

function invoiceAction(verb: string): PayableIntent['action'] | undefined {
  if (/^post(?: supplier)?$/i.test(verb)) return 'postBill'
  if (/^(?:record payment for|pay)$/i.test(verb)) return 'payment'
  if (/^apply (?:supplier )?advance to$/i.test(verb)) return 'applyAdvance'
  if (/^record credit note for$/i.test(verb)) return 'credit'
  if (/^record debit note for$/i.test(verb)) return 'debit'
  if (/^return goods for$/i.test(verb)) return 'return'
  const itc = /^(review|claim|reverse|reclaim) itc for$/i.exec(verb)?.[1].toLowerCase()
  if (itc === 'review' || itc === 'claim' || itc === 'reverse' || itc === 'reclaim') return `${itc}ITC`
}

function invoice(text: string): PayableIntent | undefined {
  const match = /^(.+) invoice(?: (\S+))?(?: line #?([1-9]\d?|100))?(?: from (.+))?$/i.exec(text)
  if (!match) return
  const [, verb, invoiceNumber, line, name] = match
  const action = invoiceAction(verb)
  if (!action || (invoiceNumber && !identifier(invoiceNumber))) return
  if (line && (!invoiceNumber || !['reviewITC', 'claimITC', 'reverseITC', 'reclaimITC', 'return'].includes(action))) return
  const selection = name ? supplier(name) : {}
  if (selection && !selection.currentSupplier) return {
    action, ...selection, ...(invoiceNumber && { invoiceNumber }), ...(line && { line: Number(line) }),
  }
}

function command(text: string): PayableIntent | undefined {
  if (/^set up (?:supplier )?payable accounts$/i.test(text)) return { action: 'setup' }
  const delivery = /^accrue (?:unbilled )?delivery(?: (\S+))?$/i.exec(text)
  if (delivery && (!delivery[1] || identifier(delivery[1]))) {
    return { action: 'accrue', ...(delivery[1] && { reference: delivery[1] }) }
  }
  const advance = /^record supplier advance(?: for (.+))?$/i.exec(text)
  if (!advance) return invoice(text)
  const selection = advance[1] ? supplier(advance[1]) : {}
  if (selection && !selection.currentSupplier) return { action: 'advance', ...selection }
}

function proposal(text: string): PayableIntent | undefined {
  const parts = /^(.+?) amount (?:₹|inr )?(\d{1,13}(?:\.\d{1,2})?)(?: on (\d{4}-\d\d-\d\d))?$/i.exec(text)
  if (!parts) return command(text)
  const [, request, raw, date] = parts
  const intent = command(request)
  if (!intent || !['accrue', 'advance', 'applyAdvance', 'payment', 'credit', 'debit'].includes(intent.action)) return
  const paise = parsePaise(raw)
  if (!paise || (date && (date.startsWith('0000') || !z.iso.date().safeParse(date).success))) return
  return { ...intent, paise, ...(date && { date }) }
}

export function payablePrompt(value: string): PayableIntent | undefined {
  if (value.length > 500 || /[;\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value) || privatePrompt(value)) return
  const text = value.trim().replace(/ +/g, ' ').replace(/^please /i, '').replace(/[?.]$/, '')
  if (/\b(?:otp|cvv|mpin|ifsc|upi id|bank account|one time password)\b/i.test(text)) return
  return report(text) ?? statement(text) ?? proposal(text)
}

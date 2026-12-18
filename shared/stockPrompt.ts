import type { StaffPermission } from './staff'
import type { WasteLocation } from './waste'

export type StockPrompt =
  | { action: 'pending'; number?: number }
  | { action: 'cancel' | 'approve' | 'reject'; number: number; record?: number }
  | { action: 'report'; number: number; location: WasteLocation; quantity: number }
  | { action: 'expiredTransfer'; number: number; location: WasteLocation; quantity: number }

export function stockPermission(intent: StockPrompt): StaffPermission | 'shared' {
  switch (intent.action) {
    case 'pending': return 'shared'
    case 'cancel': return 'receive'
    case 'report': case 'expiredTransfer': return intent.location === 'bakery' ? 'dispatch' : 'receive'
    case 'approve': case 'reject': return 'reviewStock'
  }
}

function positive(text: string) {
  const value = Number(text)
  return value > 0 && value <= 2147483647 ? value : undefined
}

export const expiredTransferExamples = {
  outlet: 'Receive 4 expired units from batch 1 at outlet',
  bakery: 'Return 3 expired units from batch 1 to bakery',
}

// An incomplete movement must never become a fresh receipt or a batch plan.
export function mentionsExpiredTransfer(text: string) {
  return /\bexpired\b/i.test(text) && /\b(?:receive|return|units?|transfer)\b/i.test(text)
}

function expiredTransfer(phrase: string): StockPrompt | undefined {
  const outlet = /^receive (\d{1,3}) expired units? from batch #?(\d{1,10}) at (?:the )?outlet$/.exec(phrase)
  const match = outlet ?? /^return (\d{1,3}) expired units? from batch #?(\d{1,10}) to (?:the )?bakery$/.exec(phrase)
  if (!match) return
  const quantity = positive(match[1])
  const number = positive(match[2])
  if (number && quantity) return { action: 'expiredTransfer', number, quantity, location: outlet ? 'outlet' : 'bakery' }
}

function review(intent: string, number: number): StockPrompt | undefined {
  const cancel = /^cancel (?:remaining )?(?:replenishment )?request(?: #?(\d{1,10}))?$/.exec(intent)
  const decision = /^(approve|reject) waste(?: report)?(?: #?(\d{1,10}))?$/.exec(intent)
  if (!cancel && !decision) return
  const entry = cancel?.[1] ?? decision?.[2]
  const record = entry && positive(entry)
  if (entry && !record) return
  const action = cancel ? 'cancel' : decision?.[1] === 'approve' ? 'approve' : 'reject'
  return record ? { action, number, record } : { action, number }
}

export function stockPrompt(text: string): StockPrompt | undefined {
  const phrase = text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.?]$/, '')
  if (mentionsExpiredTransfer(phrase)) return expiredTransfer(phrase)
  const pending = /^(?:show|review|list|open) (?:pending waste|waste awaiting review)(?: for batch #?(\d{1,10}))?$/.exec(phrase)
  if (pending) {
    if (!pending[1]) return { action: 'pending' }
    const number = positive(pending[1])
    return number ? { action: 'pending', number } : undefined
  }
  const report = /^report (\d{1,3}) units? as (bakery|outlet) waste from batch #?(\d{1,10})$/.exec(phrase)
  if (report) {
    const number = positive(report[3])
    const quantity = positive(report[1])
    const location = report[2] === 'outlet' ? 'outlet' : 'bakery'
    if (number && quantity) return { action: 'report', number, quantity, location }
    return
  }
  const match = /^(.+) for batch #?(\d{1,10})$/.exec(phrase)
  const number = match && positive(match[2])
  if (number) return review(match[1], number)
}

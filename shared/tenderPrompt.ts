import { parsePaise } from './books/posting'
import type { TenderAllocation } from './tender'

export type TenderChoice =
  | { method: 'cash' | 'upi' | 'card' }
  | { method: 'split'; allocation?: TenderAllocation }

function splitAmounts(text: string) {
  const parts = text.split(' and ')
  if (parts.length < 2 || parts.length > 3) return
  const allocation: TenderAllocation = {}
  for (const part of parts) {
    const match = /^(?:₹ ?)?(\d{1,10}(?:\.\d{1,2})?) (cash|upi|card)$/.exec(part)
    if (!match) return
    const method = match[2] as keyof TenderAllocation
    const amount = parsePaise(match[1])
    if (!amount || allocation[method] !== undefined) return
    allocation[method] = amount
  }
  return allocation
}

export function tenderPrompt(text: string): TenderChoice | undefined {
  const request = text.trim().toLowerCase().replace(/ +/g, ' ').replace(/^please /, '').replace(/[.!?]$/, '')
  if (request === 'review split payment for this bill') return { method: 'split' }
  if (request === 'review sandbox upi checkout') return { method: 'upi' }
  const match = /^review (?:the )?(upi|card|split) (?:checkout|payment)(?: with (.+))?$/.exec(request)
  if (!match) return
  const method = match[1] as 'upi' | 'card' | 'split'
  const amounts = match[2]
  if (!amounts) return { method }
  const allocation = method === 'split' && splitAmounts(amounts)
  if (allocation) return { method: 'split', allocation }
}

export function mentionsTenderPrompt(text: string) {
  return /\b(?:review|confirm|record|charge|pay)\b.*\b(?:upi|split|card payment|card checkout)\b/i.test(text)
}

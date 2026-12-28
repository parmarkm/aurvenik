import { closingInputSchema, closingSettingsSchema } from './closing'
import { reviewReason } from './reviewReason'
import { shortageDecisionSchema } from './shortages'

type Count = { action: 'count'; batch: number; location: 'bakery' | 'outlet'; quantity: number }
type Cash = { action: 'cash'; amount: string }
type Shortage = { action: 'shortage'; number: number; decision: 'found' | 'missing'; foundQuantity?: number; reason?: string }
export type ClosePreference = { action: 'cutoff'; cutoff: string } | { action: 'signer'; username: string } | { action: 'settings' }
export type ClosingRequest = Count | Cash | Shortage | ClosePreference | { action: 'saved'; day: string }
  | { action: 'current' | 'previous' | 'submit' | 'sign' | 'refresh' | 'shortages' }

// A numbered read does not select found or missing under either entry path.
export function shortageReportPrompt(text: string): { action: 'report'; number?: number } | undefined {
  const match = /^review +(?:stock +shortages|(?:stock +)?shortage +#?(\d{1,10}))[.!?]?$/i.exec(text.trim())
  if (!match) return
  if (!match[1]) return { action: 'report' }
  const number = Number(match[1])
  if (shortageDecisionSchema.shape.number.safeParse(number).success) return { action: 'report', number }
}

function shortageDecision(text: string): Shortage | undefined {
  const draft = reviewReason(text)
  if (!draft) return
  const found = /^mark (?:([1-9]\d{0,6}) units? of )?shortage #?(\d{1,10}) as found[.!?]?$/i.exec(draft.request)
  const missing = /^confirm shortage #?(\d{1,10}) as missing[.!?]?$/i.exec(draft.request)
  const number = Number(found?.[2] ?? missing?.[1])
  const { reason } = draft
  if (!shortageDecisionSchema.shape.number.safeParse(number).success) return
  if (reason && !shortageDecisionSchema.shape.reason.safeParse(reason).success) return
  return {
    action: 'shortage', number, decision: found ? 'found' : 'missing',
    ...(found?.[1] && { foundQuantity: Number(found[1]) }), ...(reason && { reason }),
  }
}

function counts(text: string): Count | Cash | undefined {
  const cash = /^(?:set )?(?:night close cash|counted cash)(?: to)? (?:₹\s*|rs\.? )?(\d+(?:\.\d{1,2})?)$/.exec(text)
  if (cash && closingInputSchema.shape.cash.safeParse(Math.round(Number(cash[1]) * 100)).success) {
    return { action: 'cash', amount: cash[1] }
  }
  const match = /^(?:set )?(bakery|outlet) count for batch #?(\d{1,10}) to (\d{1,7})$/.exec(text)
  if (!match) return
  const batch = Number(match[2])
  const quantity = Number(match[3])
  if (batch < 1 || batch > 2147483647 || quantity > 1_000_000) return
  return { action: 'count', location: match[1] === 'bakery' ? 'bakery' : 'outlet', batch, quantity }
}

function preferences(text: string): ClosePreference | undefined {
  if (/^(?:open|show) (?:night )?close settings$/.test(text)) return { action: 'settings' }
  const cutoff = /^set (?:trading[ -]day|night close|close) cut[ -]?off to (\d\d:\d\d)(?: ist)?$/.exec(text)
  if (cutoff && closingSettingsSchema.shape.cutoff.safeParse(cutoff[1]).success) return { action: 'cutoff', cutoff: cutoff[1] }
  const signer = /^set (?:the )?(?:designated )?second signer to (.+)$/.exec(text)
  if (signer && closingSettingsSchema.shape.secondSigner.safeParse(signer[1]).success) return { action: 'signer', username: signer[1] }
  if (/^(?:clear|remove) (?:the )?second signer$/.test(text)) return { action: 'signer', username: '' }
}

export function closingPrompt(text: string): ClosingRequest | undefined {
  const request = text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[!?]$/, '')
  // A username may end with a period. Never strip it to resolve another account.
  if (/^set (?:the )?(?:designated )?second signer /.test(request)) return preferences(request)
  const prompt = request.replace(/\.$/, '')
  if (/^(?:open|start|show) (?:the )?(?:current )?night close$/.test(prompt)) return { action: 'current' }
  if (/^(?:open|show|review) (?:the )?previous night close$/.test(prompt)) return { action: 'previous' }
  if (/^reconcile today['’]s collections$/.test(prompt)) return { action: 'current' }
  if (/^(?:refresh|recount) (?:the )?night close$/.test(prompt)) return { action: 'refresh' }
  if (prompt === 'show stock shortages') return { action: 'shortages' }
  if (/^(?:review|submit) (?:the )?night close$/.test(prompt)) return { action: 'submit' }
  if (/^sign(?: off)? (?:the )?night close$/.test(prompt)) return { action: 'sign' }
  const history = /^(?:open|show|review) (?:the )?saved (?:night )?close (?:for )?(\d{4}-\d\d-\d\d)$/.exec(prompt)
  if (history && closingInputSchema.shape.day.safeParse(history[1]).success) return { action: 'saved', day: history[1] }
  return counts(prompt) ?? preferences(prompt) ?? shortageDecision(text)
}

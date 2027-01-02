import { refundPrompt } from '../advanceRefunds'
import { advancePrompt } from '../advances'
import type { PreorderAction } from './index'

export function pickupPrompt(text: string) {
  const value = text.trim().toLowerCase().replace(/[.?!]$/, '')
  if (value === 'start a pickup booking for two loaves') return { action: 'book' as const, loaves: 2 }
  if (value === 'start a pickup booking') return { action: 'book' as const }
  if (value === 'review this pickup booking') return { action: 'review' as const }
  if (value === 'did my last pickup booking save') return { action: 'recover' as const }
  const handover = /^record handover for pre-order b?([1-9]\d{0,7})$/.exec(value)
  if (handover) return { action: 'pickup', reference: Number(handover[1]), handover: true } as const
  const match = /^(can i hand over pre-order|fulfil pickup|cancel pickup) b?([1-9]\d{0,7})$/.exec(value)
  if (!match) return
  const action = match[1] === 'fulfil pickup' ? 'fulfil' : match[1] === 'cancel pickup' ? 'cancel' : 'pickup'
  return { action, reference: Number(match[2]) } as const
}

// These two phrases also exist in the original Owner editor. Redirect only after activation.
export function pickupIntent(text: string) {
  const alias = text.trim().replace(/^(fulfil|cancel) pre-order /i, '$1 pickup ')
  return pickupPrompt(alias)
}

export function requiredGrant(text: string): PreorderAction[] | undefined {
  const intent = pickupIntent(text)
  if (intent) {
    if (intent.action === 'recover') return ['book', 'cancel', 'fulfil']
    return [intent.action === 'review' ? 'book' : intent.action]
  }
  const refund = refundPrompt(text)
  if (refund) return refund.action === 'list' ? ['approve', 'record'] : [refund.action === 'approve' ? 'approve' : 'record']
  if (advancePrompt(text)) return ['advance']
}

export function pickupMention(text: string) {
  const value = text.normalize('NFKC').replace(/\p{Cf}/gu, '')
  return /\b(?:pickup|pre[ -]?order|hand[\s-]*over)\b/i.test(value)
}

import { z } from 'zod'
import { shortageReasonSchema, stages, type ProductionStage } from './productionSchedule'
import { reviewReason } from './reviewReason'

type ProductionRequest =
  | { action: 'label'; number: number }
  | { action: 'stage'; number: number; stage: ProductionStage }
  | { action: 'output'; number: number; quantity: number; expiry?: string; days?: number; shortageReason?: string }

function batchId(value: string) {
  const number = Number(value)
  return number > 0 && number <= 2_147_483_647 ? number : undefined
}

function outputRequest(text: string, shortageReason?: string): ProductionRequest | undefined {
  const match = /^record (\d{1,3}) (?:units?|packets?) (?:completed|produced) for batch #?(\d{1,10}),? (?:expiry|exp|expires) (?:\+(\d{1,3}) days?|(\d{4}-\d{2}-\d{2}))$/.exec(text)
  if (!match) return
  const number = batchId(match[2])
  const quantity = Number(match[1])
  if (!number || !quantity) return
  if (shortageReason && !shortageReasonSchema.safeParse(shortageReason).success) return
  const output = { action: 'output' as const, number, quantity, ...(shortageReason && { shortageReason }) }
  if (match[4] && z.iso.date().safeParse(match[4]).success) return { ...output, expiry: match[4] }
  if (Number(match[3]) <= 365) return { ...output, days: Number(match[3]) }
}

export function productionPrompt(text: string): ProductionRequest | undefined {
  const phrase = text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.?]$/, '')
  const label = /^(?:show|open|print|reprint) (?:the )?batch label (?:for batch )?#?(\d{1,10})$/.exec(phrase)
  if (label) {
    const number = batchId(label[1])
    if (number) return { action: 'label', number }
  }
  const change = /^set batch #?(\d{1,10}) stage to (.+)$/.exec(phrase)
  if (change) {
    const number = batchId(change[1])
    const stage = stages.find(value => value.toLowerCase() === change[2])
    if (number && stage) return { action: 'stage', number, stage }
  }
  const draft = reviewReason(text)
  if (draft) return outputRequest(draft.request.toLowerCase().replace(/[.?]$/, ''), draft.reason)
}

export function mentionsProductionReview(text: string) {
  return /\bbatch\s+labels?\b|\bbatch\s+#?\d+\s+stage\b|\brecord\b.*\b(?:produced|completed)\b.*\bbatch\b/i.test(text)
}

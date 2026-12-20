import { z } from 'zod'
import { periodPrompt, type PeriodRequest } from './periodPrompt'

export type AlertFilter = 'attention' | 'all' | 'urgent' | 'risk' | 'expiry' | 'cost' | 'cycle' | 'credit'
export type AlertRequest = {
  filter: AlertFilter; item?: string; calendar?: boolean; indent?: boolean; deliveryDate?: string; period?: PeriodRequest
}

const patterns: [AlertFilter, RegExp][] = [
  ['attention', /^(?:show|open|list|view) (?:stock|inventory|material) alerts$/i],
  ['all', /^(?:show|open|view) (?:stock|material|inventory) forecasts?$/i],
  ['urgent', /^(?:what (?:should|do) (?:we|i) (?:buy|order)(?: today)?|show (?:reorder suggestions|orders due today))$/i],
  ['risk', /^(?:(?:what|which) (?:(?:materials?|ingredients?|items?) )?(?:may|will|could|might) (?:run out(?: of stock)?|go out of stock)|show (?:stockout risks?|material shortages))$/i],
  ['expiry', /^show (?:expiring materials|material (?:waste|wastage)|waste risks?)$/i],
  ['cost', /^show (?:expensive materials|material price alerts|cost alerts)$/i],
  ['cycle', /^show (?:festival|seasonal) (?:risks?|alerts)$/i],
  ['credit', /^show (?:credit options|suppliers with credit)$/i],
]

export function alertPrompt(text: string): AlertRequest | undefined {
  if (/[;\n\r]/.test(text) || text.length > 500) return
  const clean = text.trim().replace(/\s+/g, ' ').replace(/[.?]$/, '').replace(/^show me /i, 'show ')
  const period = periodPrompt(clean)
  if (period) return { filter: 'cycle', calendar: true, period }
  if (/^(?:open|show|edit) (?:the )?(?:festival|seasonal|inventory|planning) calendar$/i.test(clean)) {
    return { filter: 'cycle', calendar: true }
  }
  const indent = /^(?:create|draft|prepare) (?:an? )?indent from (?:stock alerts|forecast)(?: for (\d{4}-\d\d-\d\d))?$/i.exec(clean)
  if (indent) {
    const deliveryDate = indent[1]
    if (deliveryDate && !z.iso.date().safeParse(deliveryDate).success) return
    return { filter: 'urgent', indent: true, ...(deliveryDate && { deliveryDate }) }
  }
  for (const [filter, pattern] of patterns) if (pattern.test(clean)) return { filter }
  const item = /^(?:(?:show |check )?(?:stock forecast|forecast|stock alerts|reorder plan|credit options) for (.{1,120})|when (?:will|might) (.{1,120}) run out)$/i.exec(clean)
  const name = item?.[1] || item?.[2]
  if (name && !/[;\n]|\band (?:order|buy|send|confirm|pay|post)\b/i.test(name)) return { filter: 'all', item: name }
}

export function mentionsAlert(text: string) {
  return /\b(?:stockout|run out|out of stock|forecasts? for|reorder plan|stock alerts?|(?:stock|material) forecasts?|(?:festival|seasonal) (?:alerts?|calendar|risks?)|suppliers with credit|credit options|expiring materials|indent from forecast)\b/i.test(text)
}

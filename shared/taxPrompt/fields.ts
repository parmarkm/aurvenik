import { z } from 'zod'
import { activityNames } from '../siteOptions'
import type { Activity, RuleDraft, TaxDocument } from '../tax'

export type TaxIntent = {
  action: 'rules' | 'add' | 'replace' | 'history' | 'explain' | 'check' | 'order'
  number?: number
  siteCode?: string
  destinationCode?: string
  rule?: Partial<RuleDraft>
  document?: Partial<TaxDocument>
}

const day = z.iso.date()

export function validDate(text: string) {
  return !text.startsWith('0000-') && day.safeParse(text).success
}

export function activity(text: string): Activity | undefined {
  const value = text.toLowerCase().replace('é', 'e')
  if (Object.hasOwn(activityNames, value)) return value as Activity
}

export function itemReference(value: string) {
  return /^[\p{L}\d][\p{L}\p{M}\d ._&'’()/-]{0,99}$/u.test(value)
    && !/\b(?:save|submit|approve|confirm|delete|then|overwrite|charge|pay|password|otp|cvv|secret)\b/i.test(value)
    && !/\b(?:and|also) (?:create|add|post|show|replace|open|check|transfer|update)\b/i.test(value)
}

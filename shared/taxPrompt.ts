import { privatePrompt } from './staffPrompt'
import { checkRequest } from './taxPrompt/check'
import { ruleRequest } from './taxPrompt/rule'
import type { TaxIntent } from './taxPrompt/fields'

export type { TaxIntent } from './taxPrompt/fields'

// An unsupported tax request stays local even when submitted directly to a
// proposal endpoint. Existing labelled registration and inventory commands
// still belong to their own local parsers.
export function mentionsTax(value: string) {
  const text = value.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[\s_.-]+/g, ' ')
  return /\b(?:tax(?:es|able|ation)?|(?:ut|[cis])?g ?s ?t(?:in|n)?|h ?s ?n|s ?a ?c|cess|itc|rcm)(?:\b|(?=\d))/i.test(text)
    || /\b(?:place of supply|reverse charge|input credit|e ?way bills?|e ?invoic(?:ing|es?))\b/i.test(text)
}

function lookup(text: string): TaxIntent | undefined {
  if (/^(?:open|show|list|view) (?:the )?(?:gst|tax|gst & tax)(?: rules)?$/i.test(text)) return { action: 'rules' }
  if (/^(?:open|show|list|view) (?:saved )?(?:gst|tax) (?:history|checks|assessments)$/i.test(text)) return { action: 'history' }
  const saved = /^(?:show|open|view|explain) (?:saved )?(?:gst|tax) (?:check|assessment) #?([1-9]\d{0,8})$/i.exec(text)
  if (saved) return { action: 'explain', number: Number(saved[1]) }
  if (/^(?:explain|check|show|calculate) (?:the )?(?:gst|tax) (?:on|for) (?:this|(?:the )?current) (?:order|cart)$/i.test(text)) {
    return { action: 'order' }
  }
}

export function taxPrompt(value: string): TaxIntent | undefined {
  if (value.length > 500 || /[;\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value) || privatePrompt(value)) return
  const text = value.trim().replace(/ +/g, ' ').replace(/^please /i, '').replace(/[?.]$/, '')
  return lookup(text) ?? ruleRequest(text) ?? checkRequest(text)
}

import { hasCredential } from './private'

const opening = /^(?:open balances|(?:set|post|enter|record) opening balances?)(?: on (\d{4}-\d\d-\d\d)(.*))?$/i
const journal = /^(?:add|create|post|record) (?:a )?journal(?: entry)?(?: on (\d{4}-\d\d-\d\d)(.*))?$/i
const line = /^ (debit|credit) ([a-z0-9.-]+) ₹?(\d+(?:\.\d{1,2})?)(?= |$)/i

// Consume the entire request, preserving order and decimal strings for the same editor as manual input.
function lineFields(tail: string) {
  const fields: Record<string, string> = {}
  let count = 0
  while (tail) {
    const item = line.exec(tail)
    if (!item) break
    count++
    fields['side' + count] = item[1].toLowerCase()
    fields['code' + count] = item[2].toUpperCase()
    fields['amount' + count] = item[3]
    tail = tail.slice(item[0].length)
  }
  if (count < 2) return
  fields.count = String(count)
  if (!tail) return fields
  const note = /^ narration (.{1,250})$/i.exec(tail)?.[1]
  if (!note || hasCredential(note) || /\b(?:debit|credit) \S+ ₹?\d/i.test(note)) return
  fields.narration = note
  return fields
}

export function postingPrompt(text: string) {
  const ordinary = journal.exec(text)
  const match = ordinary ?? opening.exec(text)
  if (!match) return
  const lines = match[2] ? lineFields(match[2]) : {}
  if (!lines) return
  const fields = { date: match[1] ?? '', ...lines }
  return { action: ordinary ? 'journal' as const : 'opening' as const, fields }
}

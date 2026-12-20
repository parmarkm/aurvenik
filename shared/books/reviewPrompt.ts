import { hasCredential } from './private'
import type { BookIntent } from './intent'

const lock = /^lock (?:the )?accounting period starting (\d{4}-\d\d-\d\d)(?: reason (.{1,250}))?$/i
const reverse = /^reverse (?:book )?entry #?([1-9]\d{0,9})(?: on (\d{4}-\d\d-\d\d))?(?: reason (.{1,250}))?$/i

export function reviewPrompt(text: string): BookIntent | undefined {
  const period = lock.exec(text)
  if (period && !hasCredential(period[2] ?? '')) {
    const fields = { start: period[1], ...(period[2] && { reason: period[2] }) }
    return { action: 'lock', fields }
  }
  const entry = reverse.exec(text)
  if (!entry || hasCredential(entry[3] ?? '')) return
  const [, original, date, reason] = entry
  return { action: 'reverse', fields: { original, ...(date && { date }), ...(reason && { reason }) } }
}

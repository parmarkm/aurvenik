// Parse only an exact draft. Account codes must still resolve in the company's current chart.
const opening = /^(?:open balances|(?:set|post|enter|record) opening balances?)(?: on (\d{4}-\d\d-\d\d)(.*))?$/i
const journal = /^(?:add|create|post|record) (?:a )?journal(?: entry)?(?: on (\d{4}-\d\d-\d\d)(.*))?$/i
const pair = /^ debit ([a-z0-9.-]+) ₹?(\d+(?:\.\d{1,2})?) credit ([a-z0-9.-]+) ₹?(\d+(?:\.\d{1,2})?)$/i

export function postingPrompt(text: string) {
  const ordinary = journal.exec(text)
  const match = ordinary ?? opening.exec(text)
  if (!match) return
  const fields: Record<string, string> = { date: match[1] ?? '' }
  if (match[2]) {
    const lines = pair.exec(match[2])
    if (!lines) return
    fields.code1 = lines[1].toUpperCase()
    fields.amount1 = lines[2]
    fields.code2 = lines[3].toUpperCase()
    fields.amount2 = lines[4]
  }
  return { action: ordinary ? 'journal' as const : 'opening' as const, fields }
}

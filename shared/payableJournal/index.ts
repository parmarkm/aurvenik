import { validateChange, type Books } from '../books'
import { postingDateError } from '../books/periods'
import { posting } from '../books/posting'
import { missingAccounts, readMapping, type Mapping, type Role } from './accounts'

export { labels, mappingSchema, missingAccounts, roleCategory, suggestedCodes, type Mapping, type Role } from './accounts'

type Movement = Partial<Record<Role, number>>

// Positive paise debit a role and negative paise credit it. Do not round while netting.
function balances(mapping: Mapping, movements: readonly Movement[]) {
  const result = new Map<string, bigint>()
  for (const movement of movements) {
    for (const [role, amount] of Object.entries(movement)) {
      if (!Object.hasOwn(mapping, role) || !Number.isSafeInteger(amount)) {
        throw new RangeError('Check all account roles and use integer paise.')
      }
      const code = mapping[role as Role]
      result.set(code, (result.get(code) ?? 0n) + BigInt(amount))
    }
  }
  return result
}

function linesFor(mapping: Mapping, movements: readonly Movement[]) {
  const sums = balances(mapping, movements)
  return [...sums.keys()].sort().flatMap(code => {
    const net = sums.get(code)!
    if (!net) return []
    const paise = Math.abs(Number(net))
    if (!Number.isSafeInteger(paise)) throw new RangeError('The journal amount is too large.')
    return [{ code, side: net > 0n ? 'debit' : 'credit', paise }]
  })
}

export function journal(books: Books, mapping: Mapping, date: string, narration: string, movements: readonly Movement[]) {
  const codes = readMapping(mapping)
  if (missingAccounts(books, codes).length) throw new RangeError('Confirm payable accounts before posting.')
  const when = posting.shape.date.safeParse(date)
  if (!when.success) throw new RangeError(when.error.issues[0].message)
  const blocked = postingDateError(books.entries, date)
  if (blocked) throw new RangeError(blocked)
  const lines = linesFor(codes, movements)
  if (!lines.length) return
  const parsed = posting.safeParse({ kind: 'journal', date, narration, lines })
  if (!parsed.success) throw new RangeError(parsed.error.issues[0].message)
  const error = validateChange(books.entries, parsed.data)
  if (error) throw new RangeError(error)
  return { ...parsed.data, kind: 'journal' as const }
}

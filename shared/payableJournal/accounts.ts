import { z } from 'zod'
import { accounts, codeSchema, type BookChange, type Books } from '../books'

export const mappingSchema = z.strictObject({
  inventory: codeSchema, production: codeSchema, expense: codeSchema,
  unbilled: codeSchema, payable: codeSchema, advance: codeSchema, bank: codeSchema,
  pending: codeSchema, eligible: codeSchema, claimed: codeSchema, reversed: codeSchema,
}).refine(map => new Set(Object.values(map)).size === Object.keys(map).length, 'Use a distinct code for each role.')

export type Mapping = z.infer<typeof mappingSchema>
export type Role = keyof Mapping
type Account = Extract<BookChange, { kind: 'account' }>

export const labels: Record<Role, string> = {
  inventory: 'Material inventory', production: 'Production in progress', expense: 'Materials expense',
  unbilled: 'Goods received but unbilled', payable: 'Supplier payables', advance: 'Supplier advances',
  bank: 'Supplier payment bank or cash', pending: 'Input tax under review', eligible: 'Eligible input tax',
  claimed: 'Claimed input tax', reversed: 'Reversed input tax under review',
}

export const roleCategory: Record<Role, 'asset' | 'liability' | 'expense'> = {
  inventory: 'asset', production: 'asset', expense: 'expense', unbilled: 'liability',
  payable: 'liability', advance: 'asset', bank: 'asset', pending: 'asset',
  eligible: 'asset', claimed: 'asset', reversed: 'asset',
}

export const suggestedCodes: Mapping = {
  inventory: 'AP.STOCK', production: 'AP.WIP', expense: 'AP.EXPENSE', unbilled: 'AP.UNBILLED',
  payable: 'AP.DUE', advance: 'AP.ADVANCE', bank: 'AP.BANK', pending: 'ITC.PENDING',
  eligible: 'ITC.ELIGIBLE', claimed: 'ITC.CLAIMED', reversed: 'ITC.REVERSED',
}

export function readMapping(mapping: Mapping) {
  const parsed = mappingSchema.safeParse(mapping)
  if (!parsed.success) throw new RangeError(parsed.error.issues[0].message)
  return parsed.data
}

// Propose only missing accounts. A familiar name is never permission to change the chart.
export function missingAccounts(books: Books, mapping: Mapping): Account[] {
  if (!books.company || books.entries.some(row => row.companyId !== books.company?.id)) {
    throw new RangeError('Open the books of the selected company.')
  }
  const chart = accounts(books.entries)
  const codes = readMapping(mapping)
  const missing: Account[] = []
  for (const role of Object.keys(labels) as Role[]) {
    const code = codes[role]
    const name = labels[role]
    const category = roleCategory[role]
    const existing = chart.find(account => account.code === code)
    if (existing) {
      if (existing.category !== category) throw new RangeError(name + ' requires the ' + category + ' category.')
      continue
    }
    const conflict = chart.find(account => account.name.toLowerCase() === name.toLowerCase())
    if (conflict) throw new RangeError(name + ' already exists. Review account ' + conflict.code + '.')
    missing.push({ kind: 'account', code, category, name })
  }
  return missing
}

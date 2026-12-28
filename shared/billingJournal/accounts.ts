import { z } from 'zod'
import { accounts, codeSchema, validateChange, type BookChange, type Books } from '../books'

export const mappingSchema = z.strictObject({
  cash: codeSchema, receivable: codeSchema, refunds: codeSchema, revenue: codeSchema,
  cgst: codeSchema, sgst: codeSchema, utgst: codeSchema, igst: codeSchema, cess: codeSchema,
  upi: codeSchema.optional(), card: codeSchema.optional(), advance: codeSchema.optional(),
}).refine(map => {
  const codes = Object.values(map).filter(code => code !== undefined)
  return new Set(codes).size === codes.length
}, 'Choose a distinct code for each billing role.')

export type Mapping = z.infer<typeof mappingSchema>
export type Role = Exclude<keyof Mapping, 'upi' | 'card' | 'advance'>
type Account = Extract<BookChange, { kind: 'account' }>

export const labels: Record<Role, string> = {
  cash: 'Counter cash', receivable: 'Customer receivables', refunds: 'Customer refunds payable',
  revenue: 'Sales revenue', cgst: 'Output CGST', sgst: 'Output SGST', utgst: 'Output UTGST',
  igst: 'Output IGST', cess: 'Output cess',
}

export const roleCategory: Record<Role, 'asset' | 'liability' | 'income'> = {
  cash: 'asset', receivable: 'asset', refunds: 'liability', revenue: 'income', cgst: 'liability',
  sgst: 'liability', utgst: 'liability', igst: 'liability', cess: 'liability',
}

export const clearingAccounts = {
  upi: { label: 'UPI clearing', placeholder: 'AR.UPI' },
  card: { label: 'Card clearing', placeholder: 'AR.CARD' },
} as const

export const advanceAccount = { label: 'Customer advances', placeholder: 'AR.ADVANCE' } as const

export const suggestedCodes: Mapping = {
  cash: 'AR.CASH', receivable: 'AR.DUE', refunds: 'AR.REFUND', revenue: 'AR.SALES',
  cgst: 'OUT.CGST', sgst: 'OUT.SGST', utgst: 'OUT.UTGST', igst: 'OUT.IGST', cess: 'OUT.CESS',
}

export function readMapping(mapping: Mapping) {
  const parsed = mappingSchema.safeParse(mapping)
  if (!parsed.success) throw new RangeError(parsed.error.issues[0].message)
  return parsed.data
}

function clearingCodes(codes: Mapping) {
  return (['upi', 'card'] as const).flatMap(method => {
    const code = codes[method]
    return code ? [{ code, name: clearingAccounts[method].label, category: 'asset' as const }] : []
  })
}

// Never infer agreement to create or repurpose an account from a suggested name.
export function missingAccounts(books: Books, mapping: Mapping): Account[] {
  if (!books.company || books.entries.some(entry => entry.companyId !== books.company?.id)) {
    throw new RangeError('Open the books of the selected company.')
  }
  const codes = readMapping(mapping)
  const chart = accounts(books.entries)
  const standard = (Object.keys(labels) as Role[]).map(role =>
    ({ code: codes[role], name: labels[role], category: roleCategory[role] }))
  const clearing = clearingCodes(codes)
  const advance = codes.advance ? [{ code: codes.advance, name: advanceAccount.label, category: 'liability' as const }] : []
  const proposals: Account[] = []
  for (const { code, name, category } of [...standard, ...clearing, ...advance]) {
    const account = chart.find(row => row.code === code)
    if (account) {
      if (account.category !== category) throw new RangeError(name + ' requires the ' + category + ' category.')
      continue
    }
    const change: Account = { kind: 'account', code, name, category }
    const error = validateChange(books.entries, change)
    if (error) throw new RangeError('Review the account for ' + name + '. ' + error)
    proposals.push(change)
  }
  return proposals
}

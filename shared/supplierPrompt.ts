import { supplierDetailsSchema, type SupplierDetails } from './procurement'
import { decimal } from './purchaseDocumentFields'

export type SupplierSuggestion = { intent: 'create' | 'edit'; values: SupplierDetails }

function supplierField(text: string): [keyof SupplierDetails, unknown] | undefined {
  const string = /^(contact(?: person)?|phone|email|gstin|address|notes?) (.+)$/i.exec(text)
  if (string) {
    const key = string[1].toLowerCase().replace('contact person', 'contact').replace(/^note$/, 'notes')
    return [key as keyof SupplierDetails, string[2]]
  }
  const days = /^(?:delivery )?(lead(?: time)?|credit(?: period)?) (\d+) days?$/i.exec(text)
  if (days) return [/^lead/i.test(days[1]) ? 'leadDays' : 'creditDays', Number(days[2])]
  const amount = /^credit limit ₹?([\d,.]+)$/i.exec(text)
  if (amount) return ['creditLimit', decimal(amount[1], 2)]
  if (/^(?:status )?(?:active|inactive)$/i.test(text)) return ['active', !/inactive/i.test(text)]
}

function details(text: string) {
  const values: Record<string, unknown> = {}
  for (const part of text.split(/, *(?!\d)/)) {
    const field = supplierField(part)
    if (!field || field[1] === undefined || field[0] in values) return
    values[field[0]] = field[1]
  }
  return supplierDetailsSchema.safeParse(values).data
}

export function supplierPrompt(text: string) {
  const parts = /^(show|view|add|new|edit|update|register) supplier(?: (.{1,120}?)(?: with (.+))?)?$/i.exec(text)
  if (!parts) return
  const [, verb, name = '', fields] = parts
  if (/^(?:invoice|balances?)\b/i.test(name) || /\bwith$|,/i.test(name)) return
  if (/^(?:show|view)$/i.test(verb)) return fields ? undefined : { action: 'suppliers' as const, name }
  const action = 'supplier' as const
  if (!fields) return { action, name }
  const values = details(fields)
  if (!values) return
  const suggestion: SupplierSuggestion = { intent: /^(?:edit|update)$/i.test(verb) ? 'edit' : 'create', values }
  return { action, name, suggestion }
}

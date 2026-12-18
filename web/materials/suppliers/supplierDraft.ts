import { materialKey } from '../../../shared/materials'
import {
  latestSuppliers, procurementConflict, procurementSchema, type ProcurementInput, type ProcurementRecord,
} from '../../../shared/procurement'
import { scaled } from '../bills/billDraft'
import type { Profile } from './directory'

export const fields = [
  { key: 'supplier', title: 'Supplier name', max: 120, type: 'text' },
  { key: 'contact', title: 'Contact person', max: 120, type: 'text' },
  { key: 'phone', title: 'Phone', max: 32, type: 'tel' },
  { key: 'email', title: 'Email', max: 254, type: 'email' },
  { key: 'gstin', title: 'GSTIN', max: 15, type: 'text' },
  { key: 'address', title: 'Address', max: 240, type: 'text' },
  { key: 'notes', title: 'Notes', max: 400, type: 'text' },
] as const

export type SupplierInput = Extract<ProcurementInput, { action: 'supplier' }>

export function lookupProfile(records: ProcurementRecord[], name: string) {
  return latestSuppliers(records).find(row => materialKey(row.supplier) === materialKey(name))
}

function message(key: PropertyKey | undefined) {
  if (key === 'leadDays') return 'Enter a delivery lead time of 0 to 365 whole days.'
  if (key === 'creditDays') return 'Enter a credit period of 0 to 365 whole days.'
  if (key === 'creditLimit') return 'Enter a nonnegative credit limit in rupees with up to two decimal places.'
  if (key === 'gstin') return 'Enter a GSTIN with 15 letters or digits, or leave it empty.'
  if (key === 'phone') return 'Check the phone number. Use digits, spaces, +, brackets, dots or hyphens.'
  if (key === 'email') return 'Enter a valid email address, or leave it empty.'
  const title = fields.find(row => row.key === key)?.title ?? 'Supplier name'
  return 'Check the ' + title.toLowerCase() + '. Use a single line with a letter or number.'
}

function terms(data: FormData) {
  const dayValue = (key: string) => {
    const value = String(data.get(key) ?? '').trim()
    if (!value) return
    return /^\d+$/.test(value) ? Number(value) : NaN
  }
  const limit = String(data.get('creditLimit') ?? '').trim()
  return { leadDays: dayValue('leadDays'), creditDays: dayValue('creditDays'), creditLimit: limit ? scaled(limit, 2) : undefined }
}

export function reviewSupplier(
  data: FormData, existing: Profile | undefined, records: ProcurementRecord[], operationId: string,
): SupplierInput | string {
  const details = Object.fromEntries(fields.map(({ key }) => [key, String(data.get(key) ?? '').trim() || undefined]))
  const parsed = procurementSchema.safeParse({
    action: 'supplier', operationId, previousId: existing?.operationId,
    ...terms(data), ...details, supplier: existing?.supplier ?? details.supplier, active: data.has('active'),
  })
  if (!parsed.success) return message(parsed.error.issues[0].path[0])
  const input = parsed.data
  if (input.action !== 'supplier') return 'Check supplier details.'
  if (!existing && lookupProfile(records, input.supplier)) return 'This supplier already exists. Edit the existing profile.'
  return procurementConflict(input, records, [], '') ?? input
}

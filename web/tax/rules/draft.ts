import { ruleSchema, taxDecimal, taxUnits, validateRule, type RuleDraft, type TaxBook } from '../../../shared/tax'

type DecimalFields = 'gstBps' | 'cessBps'
export type Draft = Partial<Record<Exclude<keyof RuleDraft, 'reverse'>, string>> & { reverse: boolean }
export type Editor = { fields: Draft; patch: (change: Partial<Draft>) => void }

export function initialFields({ gstBps, cessBps, reverse, ...other }: Partial<RuleDraft>): Draft {
  return {
    ...other, reverse: reverse ?? false, gstBps: gstBps === undefined ? '' : taxDecimal(gstBps),
    cessBps: cessBps === undefined ? '0' : taxDecimal(cessBps),
  }
}

export function siteChoice(book: TaxBook, fields: Draft, siteId: string) {
  const site = book.sites.find(row => row.id === siteId)
  const activities = site?.activities ?? []
  const current = activities.find(activity => activity === fields.activity)
  return { siteId, activity: current ?? (activities.length === 1 ? activities[0] : '') }
}

export function treatmentChoice(treatment: string) {
  if (treatment === 'taxable' || !treatment) return { treatment, gstBps: '', cessBps: '0', reverse: false }
  return { treatment, gstBps: '0', cessBps: '0', reverse: false }
}

function rate(fields: Draft, key: DecimalFields) {
  const units = taxUnits(fields[key] ?? '')
  if (units === undefined || units > 10000) {
    const name = key === 'gstBps' ? 'GST' : 'cess'
    throw new Error('Enter the ' + name + ' rate from 0 to 100 with up to two decimal places.')
  }
  return units
}

export function reviewedRule(book: TaxBook, fields: Draft) {
  const result = ruleSchema.safeParse({ ...fields, gstBps: rate(fields, 'gstBps'), cessBps: rate(fields, 'cessBps') })
  if (!result.success) throw new Error(result.error.issues[0].message)
  validateRule(book, result.data)
  return result.data
}

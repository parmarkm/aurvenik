import { z } from 'zod'
import { CompanyError } from '../company'
import { registrationMatchesState } from '../registration'
import type { RuleDraft, TaxBook, TaxDocument, TaxLine, TaxRule } from './types'

const day = z.iso.date().refine(value => !value.startsWith('0000-'), 'Check the effective date.')
const description = z.string().regex(/^[^\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+$/u, 'Enter a single line.')
  .trim().normalize().overwrite(value => value.replace(/\s+/gu, ' '))
const evidence = description.min(2, 'Enter the review evidence.').max(200)
const rate = z.int().min(0).max(10_000, 'Enter a practice rate from 0 to 100%.')

export const ruleSchema = z.strictObject({
  siteId: z.uuid(), activity: z.enum(['bakery', 'cafe', 'retail', 'wholesale']),
  flow: z.enum(['sale', 'purchase', 'transfer']), item: description.min(1).max(100),
  supply: z.enum(['goods', 'restaurant']), code: z.string().trim(),
  from: day, through: day, replaces: z.uuid().optional(),
  treatment: z.enum(['taxable', 'exempt', 'nil', 'non-gst']),
  gstBps: rate, cessBps: rate, reverse: z.boolean(),
  authority: evidence, source: evidence, jurisdiction: evidence,
  conditions: evidence, example: evidence, reviewer: evidence,
}).superRefine((rule, context) => {
  function reject(field: keyof RuleDraft, message: string) {
    context.addIssue({ code: 'custom', path: [field], message })
  }
  if (rule.through < rule.from) reject('through', 'The end must be on or after the start.')
  if (rule.supply === 'restaurant') {
    if (!/^\d{6}$/.test(rule.code)) reject('code', 'Enter a six-digit SAC.')
    if (rule.flow === 'transfer') reject('supply', 'Only goods can be transferred.')
  } else if (!/^\d{4}(?:\d{2}){0,2}$/.test(rule.code)) reject('code', 'Enter a four, six or eight-digit HSN.')
  if (rule.treatment === 'taxable') {
    if (!rule.gstBps) reject('gstBps', 'Enter a positive rate for a taxable supply.')
  } else if (rule.gstBps || rule.cessBps || rule.reverse) {
    reject('treatment', 'Only taxable supplies can include GST, cess or reverse charge.')
  }
})

export const ruleInputSchema = z.strictObject({
  id: z.uuid(), companyId: z.uuid(), revision: z.int32().nonnegative(), rule: ruleSchema,
})

function review(message: string): never {
  throw new CompanyError(message, 400)
}

function checkSite(book: TaxBook, rule: RuleDraft) {
  const site = book.sites.find(row => row.id === rule.siteId && row.companyId === book.company?.id)
  if (!site?.activities.includes(rule.activity)) review('Choose a recorded site and an activity available there.')
  const periods = book.registrations.filter(row => row.siteId === site.id && row.from <= rule.through && row.through >= rule.from)
  const [period] = periods
  if (periods.length !== 1 || period.from > rule.from || period.through < rule.through ||
    period.status !== 'registered' || !registrationMatchesState(period, site.stateCode)) {
    review('Use dates inside one reviewed GST registration period for this site.')
  }
}

function reference(item: string) {
  return item.normalize().trim().replace(/\s+/gu, ' ').toLowerCase()
}

function sameScope(a: RuleDraft, b: Pick<RuleDraft, 'siteId' | 'activity' | 'flow' | 'item' | 'supply'>) {
  return a.siteId === b.siteId && a.activity === b.activity && a.flow === b.flow &&
    a.supply === b.supply && reference(a.item) === reference(b.item)
}

// Supersession is a new immutable row. Never rewrite a historical interval.
export function activeThrough(book: TaxBook, row: TaxRule) {
  const next = book.rules.find(entry => entry.rule.replaces === row.id)
  if (!next) return row.rule.through
  if (next.rule.from <= row.rule.from) return ''
  const end = new Date(next.rule.from + 'T00:00:00Z')
  end.setUTCDate(end.getUTCDate() - 1)
  return end.toISOString().slice(0, 10)
}

function checkReplacement(book: TaxBook, rule: RuleDraft) {
  const prior = book.rules.find(entry => entry.id === rule.replaces && entry.companyId === book.company?.id)
  if (!prior || !sameScope(prior.rule, rule) || prior.rule.through !== rule.through || rule.from < prior.rule.from) {
    review('Replace the same rule scope within its dates and keep its original end date.')
  }
  if (book.rules.some(entry => entry.rule.replaces === prior.id)) review('Replace the latest version of this rule.')
}

export function validateRule(book: TaxBook, rule: RuleDraft) {
  const parsed = ruleSchema.safeParse(rule)
  if (!parsed.success) review(parsed.error.issues[0].message)
  const draft = parsed.data
  checkSite(book, draft)
  if (draft.replaces) checkReplacement(book, draft)
  const clash = book.rules.some(row => row.id !== draft.replaces && row.companyId === book.company?.id &&
    sameScope(row.rule, draft) && row.rule.from <= draft.through && activeThrough(book, row) >= draft.from)
  if (clash) review('An effective rule already covers these dates. Use Replace or select a separate interval.')
}

export function findRule(book: TaxBook, document: TaxDocument, line: TaxLine): TaxRule {
  const activity = line.activity ?? document.activity
  const matches = book.rules.filter(row => row.companyId === book.company?.id &&
    sameScope(row.rule, { ...document, activity, item: line.item, supply: line.supply }) &&
    row.rule.from <= document.date && activeThrough(book, row) >= document.date)
  if (matches.length !== 1) review(matches.length
    ? 'Conflicting GST rules for ' + line.item + '. Review the rule history.'
    : 'No matching GST rule for ' + line.item + '. Check activity, date and supply type.')
  const [row] = matches
  if (!ruleSchema.safeParse(row.rule).success) review('Review the stored tax classification before using it.')
  checkSite(book, row.rule)
  return row
}

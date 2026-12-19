import { z } from 'zod'
import { line } from './details'

export const categories = [
  'FSSAI', 'Udyam / MSME', 'Shops and Establishments', 'Trade licence', 'Professional tax', 'EPFO', 'ESIC', 'Other',
] as const

export const licences = z.strictObject({
  kind: z.enum(categories, { error: 'Choose a licence type.' }),
  number: line(80).min(1).toUpperCase(),
  siteId: z.uuid().optional(),
  other: line(90).optional(),
  authority: line(120).optional(),
  from: z.iso.date().optional(),
  through: z.iso.date().optional(),
}).superRefine((values, ctx) => {
  function problem(message: string) { ctx.addIssue({ code: 'custom', message }) }
  if (values.from && values.through && values.from > values.through) problem('Check the validity dates.')
  if (values.kind === 'FSSAI' && !/^\d{14}$/.test(values.number)) problem('Enter the 14-digit FSSAI number.')
  if (values.kind === 'Other' && !values.other) problem('Enter a name for this licence.')
  if (values.kind !== 'Other' && values.other) problem('Use a custom name only for Other.')
  if (/g[.\s-]*s[.\s-]*t|goods and services tax/i.test(values.other ?? '') ||
      /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(values.number)) {
    problem('Use Add registration to record GST status by site.')
  }
})

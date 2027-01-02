import { z } from 'zod'
import type { Company } from '../company'
import { directoryUsername, type Directory } from '../directory'
import type { Site } from '../site'

export const duties = ['materialReceipt', 'dispatch', 'productReceipt', 'bakeryReview', 'outletReview'] as const
export type Duty = typeof duties[number]
export type Position = 'bakery' | 'outlet'

const site = z.union([z.uuid(), z.literal('')])
const mapping = z.strictObject({ bakeryId: site, outletId: site })
export type Mapping = z.infer<typeof mapping>

function description(limit: number) {
  return z.string().regex(/^[^\p{Cc}\p{Cf}\p{Zl}\p{Zp}]*$/u, 'Use one line of text.')
    .trim().normalize().min(2, 'Enter at least two characters.').max(limit)
}

const employee = z.strictObject({
  code: z.string().trim().regex(/^[a-zA-Z0-9][a-zA-Z0-9-]{0,19}$/, 'Use a short employee code.').toUpperCase(),
  name: description(80),
  job: description(60),
  username: z.union([directoryUsername, z.literal('')]),
  active: z.boolean(),
  recipeTrial: z.boolean().optional(),
  duties: z.array(z.enum(duties)).max(duties.length)
    .refine(list => new Set(list).size === list.length, 'Choose each duty once.'),
})
export type Employee = z.infer<typeof employee>

export const workforceInputSchema = z.strictObject({
  id: z.uuid(),
  companyId: z.uuid(),
  revision: z.int32().nonnegative(),
  directoryRevision: z.int32().nonnegative(),
  change: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('mapping'), mapping }),
    z.strictObject({ kind: z.literal('employee'), employee }),
  ]),
})

export type WorkforceInput = z.infer<typeof workforceInputSchema>
export type WorkforceEntry = WorkforceInput & { at: string; actor: string }
export type Workforce = {
  company: Company | null
  sites: Site[]
  directory: Directory
  revision: number
  mapping: Mapping | null
  employees: Employee[]
  history: WorkforceEntry[]
}

// Settings only needs operating sites and the revisions required by a mapping approval.
export type PosSites = Pick<Workforce, 'company' | 'sites' | 'revision' | 'mapping'> & {
  directoryRevision: number
}

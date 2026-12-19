import { z } from 'zod'
import { activityNames, states, type Activity } from './siteOptions'

const activity = z.enum(Object.keys(activityNames) as Activity[])

export const siteInputSchema = z.strictObject({
  id: z.uuid(),
  companyId: z.uuid(),
  code: z.string().trim().regex(/^[A-Za-z0-9-]{2,12}$/, 'Use 2–12 letters, numbers or hyphens.').toUpperCase(),
  location: z.string().regex(/^[^\p{Cc}\p{Zl}\p{Zp}]*$/u, 'Enter the location on one line.')
    .trim().min(1, 'Enter the operating location.').max(160),
  stateCode: z.string().refine(code => Object.hasOwn(states, code), 'Select a state or union territory.'),
  activities: z.array(activity).min(1, 'Select at least one activity.').max(Object.keys(activityNames).length)
    .refine(list => new Set(list).size === list.length, 'Select each activity once.'),
})

export type SiteInput = z.infer<typeof siteInputSchema>
export type Site = SiteInput & { createdAt: string }

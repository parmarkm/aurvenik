import { z } from 'zod'

export type ActivityEntry = {
  number: number; at: string; actor: string; outlet: string
  action: string; details: string; links: string[]; transactionId: string
}
export type ActivityPage = { events: ActivityEntry[]; more: boolean }

export const activityQuery = z.strictObject({
  search: z.string().trim().max(100).regex(/^[^\p{Cc}]*$/u).default(''),
  before: z.coerce.number().int().positive().max(2147483647).optional(),
})
export type ActivityQuery = z.infer<typeof activityQuery>

export function activityPrompt(text: string): ActivityQuery | undefined {
  const phrase = text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.?]$/, '')
  const request = /^(?:(?:show|open|list|view) (?:me )?)?(?:the )?(?:activity(?: log)?|audit (?:log|trail))(.*)$/.exec(phrase)
  if (!request) return
  if (!request[1]) return { search: '' }
  const item = /^ for (batch|receipt) #?0*([1-9]\d{0,9})$/.exec(request[1])
  if (item && Number(item[2]) <= 2147483647) return { search: item[1] + ' #' + item[2] }
  const staff = /^ by ([a-z0-9][a-z0-9_.-]{0,47})$/.exec(request[1])
  if (staff) return { search: 'by ' + staff[1] }
}

import { z } from 'zod'

export const labelRequestSchema = z.strictObject({
  planId: z.uuid(), operationId: z.uuid(), revision: z.int().min(0),
})
export type LabelRequest = z.infer<typeof labelRequestSchema>
export type BatchLabelJob = {
  id: string; createdAt: string
  attempts: (LabelRequest & { requestedAt: string; requestedBy: string; status: 'unconfirmed' })[]
}

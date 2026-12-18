import { z } from 'zod'
import { materialCodeSchema, newMaterialSchema } from './materialCatalog'

// Profile edits replace optional details. A blank field clears the saved value.
export const materialProfileSchema = newMaterialSchema.pick({
  operationId: true, hsn: true, gtin: true, reorderLevel: true,
}).extend({
  code: materialCodeSchema,
  version: z.int().nonnegative().max(2_147_483_646),
})

export type MaterialProfileInput = z.infer<typeof materialProfileSchema>

import { z } from 'zod'

export const brandInputSchema = z.strictObject({
  id: z.uuid(),
  companyId: z.uuid(),
  name: z.string().min(1).max(80),
})

export type BrandInput = z.infer<typeof brandInputSchema>
export type TradingBrand = {
  companyId: string
  nameAtLink: string
  currentName: string
  linkedAt: string
}

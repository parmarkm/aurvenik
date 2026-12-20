import { z } from 'zod'

export const legalNameSchema = z.string()
  .regex(/^[^\p{Cc}\p{Zl}\p{Zp}]*$/u, 'Enter the legal name on one line.')
  .trim().min(1, 'Enter the registered legal name.').max(200)

export const companyInputSchema = z.strictObject({
  id: z.uuid(),
  expected: z.null(),
  legalName: legalNameSchema,
  companyType: z.literal('private-limited'),
})

export type CompanyInput = z.infer<typeof companyInputSchema>
export type Company = Pick<CompanyInput, 'legalName' | 'companyType'> & { id: string; createdAt: string }

export class CompanyError extends Error {
  constructor(message: string, readonly statusCode: 400 | 409) { super(message) }
}

import { companyPrompt, type CompanyDraft } from '../../../shared/companyPrompt'
import { tradingBrandPrompt } from '../../../shared/tradingBrandPrompt'

export type CompanyRequest = { create?: CompanyDraft; brand?: 'link' | 'show' }

export function companyRequest(text: string): CompanyRequest | undefined {
  const create = companyPrompt(text)
  if (create) return { create }
  const brand = tradingBrandPrompt(text)
  if (brand) return { brand }
}

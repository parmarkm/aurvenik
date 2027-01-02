import { mappingPrompt } from '../../../shared/mappingPrompt'
import { companyPrompt, type CompanyDraft } from '../../../shared/companyPrompt'
import { tradingBrandPrompt } from '../../../shared/tradingBrandPrompt'
import { registrationPrompt, type RegistrationDraft } from '../../../shared/registrationPrompt'
import { sitePrompt, type SiteDraft } from '../../../shared/sitePrompt'

export type CompanyRequest = {
  outletSetup?: true
  mapping?: true
  registration?: RegistrationDraft
  site?: SiteDraft
  create?: CompanyDraft
  brand?: 'link' | 'show'
}

export function companyRequest(text: string): CompanyRequest | undefined {
  if (mappingPrompt(text)) return { mapping: true }
  const registration = registrationPrompt(text)
  if (registration) return { registration }
  const site = sitePrompt(text)
  if (site) return { site }
  const create = companyPrompt(text)
  if (create) return { create }
  const brand = tradingBrandPrompt(text)
  if (brand) return { brand }
}

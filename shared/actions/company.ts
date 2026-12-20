import { register, route } from '../../modules/operations/index'
import { companyPrompt, mentionsCompany } from '../companyPrompt'
import { tradingBrandOperation } from '../tradingBrandPrompt'
import { mentionsSite, sitePrompt } from '../sitePrompt'
import { mentionsRegistration, registrationPrompt } from '../registrationPrompt'
import { mappingPrompt, mentionsMapping } from '../mappingPrompt'
import { definePack } from './contract'

export const company = definePack({
  owner: 'company', workspace: 'Settings',
  priority: [{
    claim: mentionsRegistration,
    resolve: register('company.recordRegistration', registrationPrompt, () => route('general', 'review')),
  }],
  routes: [
    register('company.create', companyPrompt, () => route('general', 'review')),
    register('company.addSite', sitePrompt, () => route('general', 'review')),
    register('company', mappingPrompt, () => route('general', 'read')),
    register('company', tradingBrandOperation, ({ action }) => route('general', action === 'linkBrand' ? 'review' : 'read')),
  ],
  localOnly: [mentionsCompany, mentionsSite, mentionsMapping],
  local: [
    ['company.create', 'general', 'admin', 'review', 'Set the legal company to Example Foods Private Limited, a private limited company.'],
    ['company.linkBrand', 'general', 'admin', 'review', 'Link the current trading brand to my company'],
    ['company.showBrand', 'general', 'admin', 'read', 'Show which company runs this café'],
    ['company.addSite', 'general', 'admin', 'review', 'Add site BAK at Basement in Maharashtra for bakery production'],
    ['company.addSite', 'general', 'admin', 'review', 'Add site CAF at Ground floor in Maharashtra for café service and retail'],
    ['company.recordRegistration', 'general', 'admin', 'review', 'Record site BAK as unregistered from 2026-04-01 through 2027-03-31'],
    ['company.recordRegistration', 'general', 'admin', 'review',
      'Record site BAK as registered with GSTIN 27ABCDE1234F1Z5 from 2026-04-01 through 2027-03-31'],
    ['company.previewMapping', 'general', 'admin', 'read', 'Preview existing record mapping'],
    ['company.previewMapping', 'general', 'admin', 'read', 'Show existing record mapping'],
  ],
})

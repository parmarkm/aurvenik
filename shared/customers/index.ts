export { lookupSchema, normalizePhone, type CustomerDraft, type CustomerLookup } from './profile'
export {
  confirmCodeSchema, customerRefSchema, customerSchema, nextCustomer, proofSchema, requestCodeSchema,
  verifiedCustomer, CustomerError, type Customer, type CustomerInput, type CustomerOrder, type CustomerProof,
  type CustomerRef, type CustomerView,
} from './state'

export {
  privatePermissions, type CustomerPermissions,
  customerErasureSchema, privacyNotice, privateLookup, privateReview, privateSave, privateSend, type CustomerErasure,
} from './privacy'

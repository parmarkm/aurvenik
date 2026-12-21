import type {
  Customer, CustomerErasure, CustomerInput, CustomerLookup, CustomerOrder, CustomerPermissions, CustomerProof,
  CustomerRef, CustomerView, privacyNotice,
} from '../../shared/customers'
import type { StaffIdentity } from '../../shared/staff'

export interface CustomerService {
  lookup(input: CustomerLookup, user: StaffIdentity): Promise<CustomerView>
  find?(input: CustomerLookup, user: StaffIdentity): Promise<Customer | null>
  history?(ref: CustomerRef, user: StaffIdentity): Promise<CustomerOrder[]>
  auditAccess?(purpose: 'lookup' | 'details' | 'history', user: StaffIdentity, ref?: CustomerRef): Promise<void>
  save(input: CustomerInput, user: StaffIdentity, notice?: typeof privacyNotice.notice): Promise<Customer>
  permissions?(input: CustomerPermissions, user: StaffIdentity): Promise<Customer>
  target(ref: CustomerRef, user: StaffIdentity): Promise<Customer>
  verify(proof: CustomerProof, user: StaffIdentity): Promise<Customer>
  erase?(input: CustomerErasure, user: StaffIdentity): Promise<{ erased: true }>
}

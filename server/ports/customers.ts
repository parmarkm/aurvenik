import type { Customer, CustomerInput, CustomerLookup, CustomerProof, CustomerRef, CustomerView } from '../../shared/customers'
import type { StaffIdentity } from '../../shared/staff'

export interface CustomerService {
  lookup(input: CustomerLookup, user: StaffIdentity): Promise<CustomerView>
  save(input: CustomerInput, user: StaffIdentity): Promise<Customer>
  target(ref: CustomerRef, user: StaffIdentity): Promise<Customer>
  verify(proof: CustomerProof, user: StaffIdentity): Promise<Customer>
}

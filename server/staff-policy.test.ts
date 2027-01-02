import { expect, test } from 'vitest'
import { hasStaffPermission, staffRoles, type StaffRole } from '../shared/staff'
import { checkRoute } from './assistant/promptAccess'
import { mutationPermission } from './staff-policy'

const owner: StaffRole[] = ['admin']
const reviewers: StaffRole[] = [...owner, 'executive-chef']
const production: StaffRole[] = [...reviewers, 'chef']
const counter: StaffRole[] = [...owner, 'cafe', 'cashier']
const receiving: StaffRole[] = [...counter, 'receiving-helper']

test.each<[string, string, StaffRole[]]>([
  ['GET', '/api/upi-sandbox', counter], ['POST', '/api/upi-sandbox', counter],
  ['GET', '/api/upi-sandbox/:id', counter], ['POST', '/api/upi-sandbox/:id/finish', counter],
  ['POST', '/api/upi-sandbox/:id/cancel', counter],
  ['GET', '/api/settings/upi-sandbox', owner], ['PUT', '/api/settings/upi-sandbox', owner],
  ['GET', '/api/settings/payments', owner], ['PUT', '/api/settings/payments', owner],
  ['POST', '/api/settings/payments/simulate', owner], ['GET', '/api/payment-modes', counter],
  ['GET', '/api/company/demand-drafts', owner], ['PUT', '/api/company/demand-drafts', owner],
  ['GET', '/api/settings', owner], ['HEAD', '/api/settings', owner], ['PUT', '/api/settings/:section', owner],
  ['GET', '/api/settings/otp', owner], ['HEAD', '/api/settings/otp', owner], ['PUT', '/api/settings/otp', owner],
  ['POST', '/api/customers/erase', owner], ['POST', '/api/customers/lookup', counter],
  ['POST', '/api/customers/permissions', counter],
  ['POST', '/api/customers/details', counter], ['POST', '/api/customers/history', counter],
  ['GET', '/api/customers/otp', counter], ['POST', '/api/customers/otp', counter], ['POST', '/api/customers/verify', counter],
  ['GET', '/api/company/books', owner], ['HEAD', '/api/company/books', owner], ['PUT', '/api/company/books', owner],
  ['GET', '/api/company/documents', owner], ['HEAD', '/api/company/documents', owner],
  ['GET', '/api/company/documents/:revision', owner], ['HEAD', '/api/company/documents/:revision', owner],
  ['GET', '/api/company/profile', owner], ['HEAD', '/api/company/profile', owner], ['PUT', '/api/company/profile', owner],
  ['GET', '/api/company/mapping', owner], ['HEAD', '/api/company/mapping', owner],
  ['GET', '/api/company/registrations', owner], ['HEAD', '/api/company/registrations', owner],
  ['PUT', '/api/company/registrations', owner],
  ['GET', '/api/company/sites', owner], ['HEAD', '/api/company/sites', owner], ['PUT', '/api/company/sites', owner],
  ['GET', '/api/company/brand', owner], ['HEAD', '/api/company/brand', owner], ['PUT', '/api/company/brand', owner],
  ['GET', '/api/company', owner], ['HEAD', '/api/company', owner], ['PUT', '/api/company', owner],
  ['GET', '/api/materials/settlements', production], ['GET', '/api/materials/book', production],
  ['PUT', '/api/materials/receipts', production], ['PUT', '/api/materials/bills', production],
  ['PUT', '/api/materials/catalog', production], ['PUT', '/api/materials/procurement', production],
  ['PUT', '/api/batches/:number/receipts', receiving], ['PUT', '/api/purchases', receiving],
  ['GET', '/api/recipes', production], ['HEAD', '/api/recipes', production],
  ['PUT', '/api/inventory', production], ['PUT', '/api/materials/settlements', reviewers],
  ['PUT', '/api/batches/:number/waste/:id/decision', reviewers],
  ['PUT', '/api/batches/:number/waste/bakery', [...production, 'dispatch-helper']],
  ['PUT', '/api/batches/:number/waste/outlet', receiving],
  ['PUT', '/api/staff', owner], ['GET', '/api/activity', owner], ['PUT', '/api/closing/shortages', owner],
  ['GET', '/api/closing', counter], ['PUT', '/api/closing/sign', counter], ['PUT', '/api/closing/submit', counter],
  ['PUT', '/api/preorder-refunds/record', counter],
  ['POST', '/api/holds/amend', counter],
  ['GET', '/api/checkout/member-setup', counter], ['HEAD', '/api/checkout/member-setup', counter],
  ['POST', '/api/checkout/member', counter],
  ['POST', '/api/checkout/member-discount', counter],
  ['POST', '/api/checkout/total', counter],
  ['POST', '/api/checkout', counter], ['POST', '/api/checkout/validate', counter], ['GET', '/api/sales/today', counter],
])('%s %s checks the assigned roles', (method, path, allowed) => {
  const permission = mutationPermission(method, path)
  expect(staffRoles.filter(role => permission === 'read' || hasStaffPermission(role, permission))).toEqual(allowed)
})

test.each<[string, StaffRole[]]>([
  ['Approve ingredient flour', reviewers], ['Reject packaging Bread bag', reviewers],
  ['Approve waste report #1 for batch 1', reviewers], ['Reject waste report #1 for batch 1', reviewers],
  ['Show supplier balances', production], ['Show purchase bills', production],
  ['Receive 2 kg of Wheat flour', production], ['Receive 20 units of Bread bag', production],
  ['Open inventory management', production], ['Receive materials', production],
  ['Receive products', receiving], ['Receive resale product', receiving], ['Receive 7 units from batch 1', receiving],
  ['Count 30 g of Beans because shift check', production],
  ['Return stock for purchase bill 123', reviewers], ['Record payment for purchase bill 123', owner],
  ['Record credit note for supplier invoice 123', owner], ['Show staff', owner],
  ['Show average order value today', counter],
  ['Show this order’s member discount.', counter],
  ['Find a member for this order.', counter], ['Verify membership for this order.', counter],
  ['Explain this bill.', counter], ['Review total', counter],
  ['Open sandbox UPI simulator', owner], ['Review sandbox UPI checkout', counter],
  ['Open payment settings', owner], ['Enable demand drafts', owner], ['Test simulated payment gateway', owner],
  ['Show demand drafts', owner], ['Record demand draft for invoice TI/26/000001', owner],
  ['Review demand draft clearance', owner], ['Review demand draft return', owner],
  ['Show pre-order refunds', [...reviewers, 'cafe', 'cashier']],
  ['Approve advance refund for pre-order B12', reviewers], ['Record advance refund for pre-order B12', counter],
])('local AI applies the assigned roles for %s', (text, allowed) => {
  for (const role of staffRoles) {
    if (allowed.includes(role)) expect(checkRoute('', text, role)).toHaveProperty('destination')
    else expect(() => checkRoute('', text, role)).toThrow(/account/)
  }
})

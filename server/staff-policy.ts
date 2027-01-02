import type { StaffPermission } from '../shared/staff'

const checkoutPosts = new Set([
  '/api/checkout/member-discount',
  '/api/checkout', '/api/checkout/total', '/api/checkout/member', '/api/checkout/validate', '/api/checkout/readiness',
])

const workspacePermissions = new Map<string, StaffPermission | 'read'>([
  ['/api/checkout/member-setup', 'counter'],
  ['/api/recipes/sale-approval', 'admin'], ['/api/recipes/sale-review', 'production'],
  ['/api/closing', 'counter'], ['/api/closing/submit', 'counter'], ['/api/closing/sign', 'counter'],
  ['/api/pickups/handover', 'read'],
  ['/api/pickups', 'read'], ['/api/pickups/lookup', 'read'], ['/api/pickups/review', 'read'],
  ['/api/preorder-advances', 'counter'], ['/api/preorder-advances/preview', 'counter'],
  ['/api/sale-returns', 'counter'], ['/api/sale-returns/review', 'counter'], ['/api/sale-returns/:receipt', 'counter'],
  ['/api/preorder-refunds', 'read'], ['/api/preorder-refunds/approve', 'read'],
  ['/api/preorder-refunds/record', 'counter'], ['/api/payment-modes', 'counter'],
])

export function mutationPermission(method: string, url: string): StaffPermission | 'read' {
  if (url === '/api/intelligence' || url === '/api/production-advice' || url === '/api/production-advice/review') return 'production'
  if (url === '/api/settings' || url.startsWith('/api/settings/')) return 'admin'
  if (url === '/api/customers/erase') return 'admin'
  if (url === '/api/customers' || url.startsWith('/api/customers/')) return 'counter'
  if (url === '/api/carts/release') return 'admin'
  if (url === '/api/carts' || url === '/api/carts/recover' || url === '/api/carts/claim' || url === '/api/carts/unclaim') return 'counter'
  if (url === '/api/activity' || url === '/api/company' || url.startsWith('/api/company/')) return 'admin'
  if (url === '/api/closing/shortages') return method === 'GET' || method === 'HEAD' ? 'counter' : 'admin'
  if (url === '/api/staff/employees') return 'admin'
  if (url === '/api/staff' || url === '/api/assistant/menu' || url === '/api/closing/settings') return 'admin'
  // Kitchen routes check production or counter rights for the specific transition.
  if (url === '/api/holds/kitchen' || url === '/api/holds/kitchen/:number') return 'read'
  if (url === '/api/sales/today' || url === '/api/holds' || url.startsWith('/api/holds/')) return 'counter'
  if (url === '/api/assistant/order' || url === '/api/assistant/hold') return 'counter'
  if (url === '/api/assistant/batch' || url === '/api/assistant/recipe') return 'production'
  if (url === '/api/materials/calendar' && method === 'PUT') return 'reviewStock'
  if (url === '/api/materials/settlements' && method === 'PUT') return 'reviewStock'
  if (url === '/api/studio' || url.startsWith('/api/studio/')) return 'production'
  if (url === '/api/recipes' || url === '/api/inventory' || url === '/api/materials' || url.startsWith('/api/materials/')) return 'production'
  if (url === '/api/upi-sandbox' || url.startsWith('/api/upi-sandbox/')) return 'counter'
  if (workspacePermissions.has(url)) return workspacePermissions.get(url)!
  if (method === 'GET' || method === 'HEAD') return 'read'
  if (method === 'POST' && (url === '/api/assistant' || url === '/api/assistant/insight')) return 'read'
  if (method === 'PUT') return putPermission(url)
  if (method === 'POST' && checkoutPosts.has(url)) return 'counter'
  return 'admin'
}

function putPermission(url: string): StaffPermission {
  if (/^\/api\/batches\/[^/]+\/label$/.test(url)) return 'label'
  if (/^\/api\/batches\/[^/]+\/waste\/[^/]+\/decision$/.test(url)) return 'reviewStock'
  if (url === '/api/purchases') return 'receive'
  if (/^\/api\/batches\/[^/]+\/waste\/outlet$/.test(url)) return 'receive'
  if (/^\/api\/batches\/[^/]+\/waste\/bakery$/.test(url)) return 'dispatch'
  if (/^\/api\/batches\/[^/]+\/replenishments(?:\/cancel)?$/.test(url)) return 'receive'
  if (url === '/api/stock/reservation') return 'counter'
  if (url === '/api/batches' || /^\/api\/batches\/[^/]+\/(?:output|production)$/.test(url)) return 'production'
  if (/^\/api\/batches\/[^/]+\/dispatches$/.test(url)) return 'dispatch'
  if (/^\/api\/batches\/[^/]+\/receipts$/.test(url)) return 'receive'
  return 'admin'
}

import type { StaffPermission } from '../shared/staff'

export function mutationPermission(method: string, url: string): StaffPermission | 'read' {
  if (url === '/api/materials' || url === '/api/materials/receipts') return 'production'
  if (url === '/api/closing' || url === '/api/closing/submit' || url === '/api/closing/sign') return 'counter'
  if (method === 'GET' || method === 'HEAD') return 'read'
  if (method === 'POST' && ['/api/assistant', '/api/assistant/batch', '/api/assistant/order',
    '/api/assistant/hold', '/api/assistant/menu', '/api/assistant/recipe'].includes(url)) return 'read'
  if (method === 'PUT') {
    if (/^\/api\/batches\/[^/]+\/waste\/outlet$/.test(url)) return 'receive'
    if (/^\/api\/batches\/[^/]+\/waste\/bakery$/.test(url)) return 'dispatch'
    if (/^\/api\/batches\/[^/]+\/replenishments(?:\/cancel)?$/.test(url)) return 'receive'
    if (url === '/api/stock/reservation') return 'counter'
    if (url === '/api/batches' || url === '/api/recipes' || /^\/api\/batches\/[^/]+\/(?:output|production)$/.test(url)) return 'production'
    if (/^\/api\/batches\/[^/]+\/dispatches$/.test(url)) return 'dispatch'
    if (/^\/api\/batches\/[^/]+\/receipts$/.test(url)) return 'receive'
  }
  if (method === 'POST' && (url === '/api/checkout' || url === '/api/holds' || url.startsWith('/api/holds/'))) return 'counter'
  return 'admin'
}

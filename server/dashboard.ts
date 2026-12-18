import type { FastifyInstance } from 'fastify'
import type { ServerResponse } from 'node:http'
import { hasStaffPermission } from '../shared/staff'
import { staffRole } from './staff'
import type { dashboardStore } from './store/dashboard'

// Send only invalidations. Every read is a new, authorized snapshot.
function subscribe(streams: Set<ServerResponse>, stream: ServerResponse) {
  stream.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-store, no-transform',
    'X-Accel-Buffering': 'no',
    'X-Content-Type-Options': 'nosniff',
  })
  streams.add(stream)
  stream.write('retry: 2000\ndata: refresh\n\n')
  const heartbeat = setInterval(() => stream.write(': connected\n\n'), 20000)
  stream.once('close', () => {
    clearInterval(heartbeat)
    streams.delete(stream)
  })
}

export function registerDashboard(app: FastifyInstance, dashboard: ReturnType<typeof dashboardStore>) {
  const streams = new Set<ServerResponse>()
  app.get('/api/dashboard', request => {
    const role = staffRole(request)
    return dashboard.read(hasStaffPermission(role, 'counter'), hasStaffPermission(role, 'production'))
  })
  app.get('/api/dashboard/events', (_request, reply) => {
    reply.hijack()
    subscribe(streams, reply.raw)
  })
  app.addHook('onResponse', async (request, reply) => {
    const path = request.routeOptions.url ?? ''
    if (reply.statusCode >= 300 || !['POST', 'PUT', 'DELETE'].includes(request.method)) return
    if (path.startsWith('/api/assistant') || path.startsWith('/api/settings/ai/test')) return
    for (const stream of streams) {
      if (path === '/api/staff' || path === '/staff/sign-out' || path === '/staff/switch' || !stream.write('data: refresh\n\n')) stream.end()
    }
  })
  app.addHook('preClose', async () => { for (const stream of streams) stream.end() })
}

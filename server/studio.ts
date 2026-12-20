import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { studioSchema, StudioError } from '../shared/studio'
import type { StudioService } from './ports/studio'
import { identity } from './staffIdentity'

const limit = 80 * 1024 * 1024

function destination(request: FastifyRequest) {
  const result = z.strictObject({ siteId: z.uuid().optional() }).safeParse(request.query)
  if (!result.success) throw new StudioError('Choose the bakery site.', 400)
  return result.data.siteId
}

// Preserve the exact bytes (including duplicate keys) only on this route.
function upload(app: FastifyInstance, store: StudioService) {
  app.register(async scope => {
    scope.removeContentTypeParser('application/json')
    scope.addContentTypeParser('application/json', { parseAs: 'buffer', bodyLimit: limit },
      (_request, body, done) => done(null, body))
    scope.post('/api/studio/preview', { bodyLimit: limit }, async request => {
      const site = destination(request)
      if (!site || !Buffer.isBuffer(request.body)) throw new StudioError('Choose the site and a JSON package.', 400)
      return store.preview(request.body, site, identity(request))
    })
  })
}

function downloads(app: FastifyInstance, store: StudioService) {
  app.get<{ Params: { id: string } }>('/api/studio/files/:id', async (request, reply) => {
    const { type, data } = await store.file(request.params.id, identity(request))
    reply.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'self'")
    reply.header('Cross-Origin-Resource-Policy', 'same-origin')
    return reply.type(type).send(Buffer.from(data, 'base64'))
  })
  app.get<{ Params: { id: string } }>('/api/studio/reference/:id', request =>
    store.reference(request.params.id, identity(request)))
}

export function registerStudio(app: FastifyInstance, store: StudioService) {
  upload(app, store)
  downloads(app, store)
  app.get('/api/studio', request => store.read(destination(request), identity(request)))
  app.delete<{ Params: { token: string } }>('/api/studio/preview/:token', async request => {
    await store.cancel(request.params.token, identity(request))
    return { cancelled: true }
  })
  app.put('/api/studio', { bodyLimit: 6 * 1024 * 1024 }, request => {
    const parsed = studioSchema.safeParse(request.body)
    if (!parsed.success) throw new StudioError('Review ' + parsed.error.issues[0].path.join(' → ') + ' and try again.', 400)
    return store.save(parsed.data, identity(request))
  })
}

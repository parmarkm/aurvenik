import type { Services } from './ports'
import type { FastifyInstance } from 'fastify'
import type { BookInput } from '../shared/books'
import { staffActor } from './staff'

export function registerBooks(app: FastifyInstance, store: Services['books']) {
  app.get('/api/company/books', async () => store.books())
  app.put<{ Body: BookInput }>('/api/company/books', async request =>
    store.saveBook(request.body, staffActor(request)))
}

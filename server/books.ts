import type { FastifyInstance } from 'fastify'
import type { BookInput } from '../shared/books'
import { staffActor } from './staff'
import type { booksStore } from './store/books'

export function registerBooks(app: FastifyInstance, store: ReturnType<typeof booksStore>) {
  app.get('/api/company/books', async () => store.books())
  app.put<{ Body: BookInput }>('/api/company/books', async request =>
    store.saveBook(request.body, staffActor(request)))
}

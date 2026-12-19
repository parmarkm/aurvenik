import type { FastifyInstance } from 'fastify'
import type { CompanyInput } from '../shared/company'
import { staffActor } from './staff'
import type { companyStore } from './store/company'

export function registerCompany(app: FastifyInstance, company: ReturnType<typeof companyStore>) {
  app.get('/api/company', async () => company.read())
  app.put<{ Body: CompanyInput }>('/api/company', async request => company.create(request.body, staffActor(request)))
}

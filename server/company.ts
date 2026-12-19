import type { FastifyInstance } from 'fastify'
import type { CompanyInput } from '../shared/company'
import { staffActor } from './staff'
import type { BrandInput } from '../shared/tradingBrand'
import type { RegistrationInput } from '../shared/registration'
import type { SiteInput } from '../shared/site'
import type { organizationStore } from './store/organization'

export function registerCompany(app: FastifyInstance, company: ReturnType<typeof organizationStore>) {
  app.get('/api/company/registrations', async () => company.registrations())
  app.put<{ Body: RegistrationInput }>('/api/company/registrations', async request =>
    company.recordRegistration(request.body, staffActor(request)))
  app.get('/api/company/sites', async () => company.sites())
  app.put<{ Body: SiteInput }>('/api/company/sites', async request => company.addSite(request.body, staffActor(request)))
  app.get('/api/company/brand', async () => company.brand())
  app.put<{ Body: BrandInput }>('/api/company/brand', async request => company.linkBrand(request.body, staffActor(request)))
  app.get('/api/company', async () => company.read())
  app.put<{ Body: CompanyInput }>('/api/company', async request => company.create(request.body, staffActor(request)))
}

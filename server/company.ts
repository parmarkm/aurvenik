import { z } from 'zod'
import { CompanyError } from './store/company'
import type { FastifyInstance } from 'fastify'
import type { StaffSource } from './directory'
import type { CompanyInput } from '../shared/company'
import { staffActor } from './staff'
import type { BrandInput } from '../shared/tradingBrand'
import type { ProfileInput } from '../shared/profile'
import type { RegistrationInput } from '../shared/registration'
import type { SiteInput } from '../shared/site'
import type { organizationStore } from './store/organization'

const mappingQuery = z.strictObject({
  page: z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.int().positive()).optional(),
})

export function registerCompany(app: FastifyInstance, company: ReturnType<typeof organizationStore>, staff: StaffSource) {
  app.get('/api/company/profile', async () => company.profile())
  app.put<{ Body: ProfileInput }>('/api/company/profile', async request =>
    company.saveProfile(request.body, staffActor(request), staff.managed ? undefined : await staff.read()))
  app.get('/api/company/mapping', async request => {
    const input = mappingQuery.safeParse(request.query)
    if (!input.success) throw new CompanyError('Choose a valid preview page.', 400)
    return company.previewMapping(input.data.page)
  })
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

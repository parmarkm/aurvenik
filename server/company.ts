import { z } from 'zod'
import { registerBooks } from './books'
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

const revision = z.string().regex(/^[1-9]\d{0,9}$/).transform(Number).pipe(z.int32().positive())

function registerDocuments(app: FastifyInstance, company: ReturnType<typeof organizationStore>) {
  app.get('/api/company/documents', async () => company.documents())
  app.get<{ Params: { revision: string } }>('/api/company/documents/:revision', async (request, reply) => {
    const parsed = revision.safeParse(request.params.revision)
    if (!parsed.success) throw new CompanyError('Choose a valid document version.', 400)
    const result = await company.document(parsed.data)
    if (!result) return reply.code(404).send({ message: 'Document version not found.' })
    return result
  })
}

export function registerCompany(app: FastifyInstance, company: ReturnType<typeof organizationStore>, staff: StaffSource) {
  registerBooks(app, company)
  registerDocuments(app, company)
  app.get('/api/company/profile', async () => company.profile())
  app.put<{ Body: ProfileInput }>('/api/company/profile', { bodyLimit: 9 * 1024 * 1024 }, async request =>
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

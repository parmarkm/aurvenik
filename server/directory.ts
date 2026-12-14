import type { FastifyInstance } from 'fastify'
import { directoryInputSchema, type Directory } from '../shared/directory'
import type { directoryStore } from './store/staffDirectory'
import { staffActor, type StaffOptions } from './staff'

export type DirectoryStore = ReturnType<typeof directoryStore>

export function staffSource(file?: StaffOptions, db?: DirectoryStore) {
  async function read(): Promise<Directory> {
    if (!file && db) return db.read()
    const accounts = file?.accounts.map(({ username, role }) => ({ username, role, active: true })) ?? []
    return { revision: 0, accounts }
  }
  return {
    read,
    required: async () => !!file || !!(db && (await db.read()).accounts.length),
    account: async (name: string) => file ? file.accounts.find(account => name === account.username) : db?.account(name),
    managed: file ? undefined : db,
  }
}

export type StaffSource = ReturnType<typeof staffSource>

export function registerDirectory(app: FastifyInstance, source: StaffSource, revoke: (username: string) => void) {
  app.get('/api/staff', async () => ({ ...await source.read(), managedExternally: !source.managed }))
  app.put('/api/staff', async (request, reply) => {
    const input = directoryInputSchema.safeParse(request.body)
    if (!source.managed) return reply.code(403).send({ message: 'Accounts are managed externally.' })
    if (!input.success) return reply.code(400).send({ message: 'Check the username, role and password.' })
    return source.managed.save(input.data, staffActor(request), () => revoke(input.data.username))
  })
}

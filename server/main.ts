import { arkLookup } from './arkLookup'
import type { Services } from './ports'
import { access, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import lockfile from 'proper-lockfile'
import { environmentGateway } from './customerOtp'
import { buildApp } from './app'
import { readStaffAccounts } from './staff-config'
import { practiceEntitlements, practiceMembers } from './practiceMembers'
import { openStore } from './store'
import { preparePracticeStock } from './store/practiceStock'

const webRoot = resolve(import.meta.dirname, '../dist')
const connected = process.argv.includes('--ark-reader')
const practice = connected || process.argv.includes('--practice-stock')
const dataDir = practice
  ? resolve(process.env.AURVENIK_PRACTICE_ROOT || '.aurvenik', connected ? 'connected' : '.', 'practice-counter')
  : resolve(process.env.AURVENIK_DATA_DIR || '.aurvenik/data')

function assistantConfig() {
  const baseUrl = process.env.OLLAMA_URL?.trim()
  const model = process.env.OLLAMA_MODEL?.trim()
  return baseUrl && model ? { baseUrl, model } : undefined
}

async function connection(store: Pick<Services, 'directory'>) {
  const host = connected ? '127.0.0.1' : process.env.HOST || '127.0.0.1'
  const file = process.env.AURVENIK_STAFF_FILE
  const secure = process.env.AURVENIK_SECURE_COOKIES === '1'
  if (file && !(await store.directory.read()).accounts.length) {
    await store.directory.seed(await readStaffAccounts(file))
  }
  const configured = (await store.directory.read()).accounts.length > 0
  if (!['127.0.0.1', '::1'].includes(host) && (!configured || !secure)) {
    throw Object.assign(new Error('Staff accounts and secure cookies are required for network binding.'), { code: 'ESTAFFHOST' })
  }
  return { host, secure }
}

async function serve(store: Services) {
  const { host, secure } = await connection(store)
  const app = buildApp(store, assistantConfig(), undefined, undefined, secure, undefined, environmentGateway())
  try {
    await app.register(fastifyStatic, { root: webRoot })
    const address = await app.listen({
      host,
      port: Number(process.env.PORT || (practice ? '3001' : '3000')),
    })
    console.log(`Aurvenik demo running at ${address}`)
    await new Promise<void>(stop => {
      process.once('SIGINT', () => stop())
      process.once('SIGTERM', () => stop())
    })
  } finally {
    await app.close()
  }
}

async function run() {
  const reader = connected ? arkLookup(process.env.ARK_POS_SECRET ?? '') : undefined
  await access(resolve(webRoot, 'index.html'))
  await mkdir(dataDir, { recursive: true, mode: 0o700 })
  const release = await lockfile.lock(dataDir)
  try {
    const members = practice && !connected ? practiceMembers : undefined
    const offers = practice && !connected ? practiceEntitlements : undefined
    const store = await openStore(dataDir, undefined, true, undefined, practice, undefined, members, offers, reader)
    try {
      if (practice) {
        await preparePracticeStock(store)
        console.log(connected ? 'ARK read-only lookup. Practice counter only.' : 'Using the separate practice counter with sample bread stock.')
      }
      await serve(store)
    } finally {
      await store.close()
    }
  } finally {
    await release()
  }
}

run().catch((error: NodeJS.ErrnoException) => {
  if (error.code === 'ELOCKED') console.error('Another counter is using the data directory.')
  else if (error.code === 'EADDRINUSE') console.error('The counter port is in use. Set PORT to a free port.')
  else if (error.code === 'ENOENT') console.error('Check the data directory and run pnpm build before starting.')
  else if (error.code === 'ESTAFFHOST') console.error(error.message)
  else console.error('Counter error. Check the build, host, port and data directory permissions.')
  process.exitCode = 1
})

import { stockCoffee } from './cleared-sale'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { openStore } from '../server/store'
import { preparePracticeStock } from '../server/store/practiceStock'
import { buildSignedInApp } from './fixture-app'

const store = await openStore()
const app = buildSignedInApp(store)
try {
  await stockCoffee(store)
  await preparePracticeStock(store)
  await app.register(fastifyStatic, { root: resolve('dist') })
  await app.listen({ host: '127.0.0.1', port: Number(process.env.PORT) })
  await new Promise<void>(done => {
    process.once('SIGTERM', () => done())
    process.once('SIGINT', () => done())
  })
} finally {
  await app.close()
  await store.close()
}

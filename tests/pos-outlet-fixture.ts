import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test as base, type Page } from '@playwright/test'
import { buildApp } from '../server/app'
import { openStore } from '../server/store'
import { owner } from './employee-fixture'
import { login } from './practice-day/setup'

export type Store = Awaited<ReturnType<typeof openStore>>
export type Counter = { store: Store; reads: () => number }

async function localOnly(page: Page, origin: string) {
  let denied = 0
  await page.context().route(url => url.origin !== origin || url.pathname.startsWith('/api/assistant'), route => {
    const request = route.request()
    if (request.url() === origin + '/api/assistant' && !/NUARK-/i.test(request.postData() ?? '')) return route.continue()
    denied++
    return route.abort()
  })
  return () => denied
}

export const test = base.extend<{ counter: Counter }>({
  counter: async ({ page }, use) => {
    let calls = 0
    const reader = async () => {
      calls++
      return { maskedCard: 'NUARK-•••92P', wallet: 'family' as const, displayName: 'Asha',
        profileBps: 1150, checkout: false as const, preferences: [], revision: 'fixture' }
    }
    const store = await openStore(undefined, undefined, true, undefined, true, undefined, undefined, undefined, reader)
    const app = buildApp(store)
    try {
      const password = randomUUID()
      await store.directory.setup({ username: owner, password, operationId: randomUUID() })
      await app.register(fastifyStatic, { root: resolve('dist') })
      const url = await app.listen({ host: '127.0.0.1', port: 0 })
      const denied = await localOnly(page, url)
      await page.goto(url)
      await login(page, { username: owner, password })
      await use({ store, reads: () => calls })
      expect(denied()).toBe(0)
      expect((await store.today()).count).toBe(0)
    } finally {
      await app.close()
      await store.close()
    }
  },
})

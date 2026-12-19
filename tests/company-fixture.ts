import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { openStore } from '../server/store'
import { buildSignedInApp } from './fixture-app'
import { button } from './batch-fixture'

export const legalName = 'Example Foods Private Limited'
export const createCompany = `Set the legal company to ${legalName}, a private limited company.`
type Store = Awaited<ReturnType<typeof openStore>>

export async function ownerPractice(page: Page, exercise: (store: Store) => Promise<void>) {
  test.setTimeout(90_000)
  const store = await openStore()
  const app = buildSignedInApp(store, { baseUrl: 'http://127.0.0.1:1', model: 'default' })
  try {
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await expect(button(page, 'Add Cappuccino')).toBeVisible()
    await exercise(store)
  } finally {
    await app.close()
    await store.close()
  }
}

export async function askOwner(page: Page, prompt: string) {
  await button(page, 'Ask AI').click()
  await page.getByLabel('AI request').fill(prompt)
  await button(page, 'Ask').click()
  await expect(page.getByRole('dialog', { name: 'Ask Aurvenik' })).toBeHidden()
}

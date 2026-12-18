import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildSignedInApp as buildApp } from './fixture-app'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { openWorkspace } from './workspace'

async function openEditor(page: Page, ai: boolean) {
  if (ai) {
    await button(page, 'Ask AI').click()
    await page.getByLabel('AI request').fill('Set packaging for Pineapple Cake to 1 Cake box per unit')
    await button(page, 'Ask').click()
  } else {
    await openWorkspace(page, 'Recipes')
    await page.getByLabel('Menu item', { exact: true }).selectOption('pineapple')
    await button(page, 'Edit packaging').click()
    await page.getByLabel('Packaging name 1').fill('Cake box')
  }
  await expect(page.getByLabel('Packaging units 1')).toHaveValue('1')
}

async function review(page: Page) {
  await button(page, 'Add packaging material').click()
  await page.getByLabel('Packaging name 2').fill('CAKE BOX')
  await button(page, 'Review recipe').click()
  await expect(page.getByRole('alert')).toContainText('one line per packaging')
  await page.getByLabel('Packaging name 2').fill('Label')
  await page.getByLabel('Packaging units 2').fill('2')
  await button(page, 'Review recipe').click()
  await expect(page.getByRole('dialog')).toContainText('New packaging per item')
}

async function removePackaging(page: Page) {
  await button(page, 'Edit packaging').click()
  await button(page, 'Remove packaging 2').click()
  await button(page, 'Remove packaging 1').click()
  await button(page, 'Review recipe').click()
  await expect(page.getByRole('dialog')).toContainText('Remove all packaging')
  await button(page, 'Save change').click()
  await expect(page.getByText('No packaging set.')).toBeVisible()
}

for (const ai of [true, false]) {
  test((ai ? 'prompt' : 'manual') + ' packaging is reviewed before saving', async ({ page }) => {
    test.setTimeout(60_000)
    const store = await openStore()
    const cake = async () => (await store.recipes.list()).find(recipe => recipe.productId === 'pineapple')
    const app = buildApp(store, ai ? { baseUrl: 'http://127.0.0.1:4000', model: 'default' } : undefined)
    try {
      await app.register(fastifyStatic, { root: resolve('dist') })
      await page.setViewportSize({ width: 360, height: 740 })
      await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
      await openEditor(page, ai)
      await review(page)
      expect((await cake())?.revision).toBe(1)
      await button(page, 'Save change').click()
      await expect(page.getByText('Recipe saved.')).toBeVisible()
      const packaging = [{ name: 'Cake box', units: 1 }, { name: 'Label', units: 2 }]
      expect(await cake()).toMatchObject({ revision: 2, packaging })
      await removePackaging(page)
      expect(await cake()).toMatchObject({ revision: 3, packaging: [] })
    } finally { await app.close(); await store.close() }
  })
}

import { createHash } from 'node:crypto'
import { expect, type Page } from '@playwright/test'

export const upload = '**/api/branding/logos'

export async function logoServer(page: Page) {
  const images = new Map<string, Buffer>()
  await page.route(upload, route => {
    expect(route.request().method()).toBe('POST')
    const png = Buffer.from(route.request().postDataJSON().data, 'base64')
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
    expect(png.length).toBeLessThanOrEqual(512 * 1024)
    const id = createHash('sha256').update(png).digest('hex')
    images.set(id, png)
    return route.fulfill({ json: { id } })
  })
  await page.route(upload + '/*', route => {
    const id = new URL(route.request().url()).pathname.split('/').at(-1)!
    expect(images.has(id)).toBe(true)
    return route.fulfill({ contentType: 'image/png', body: images.get(id) })
  })
  return images
}

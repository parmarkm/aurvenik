import { openWorkspace } from './workspace'
import { logoServer, upload } from './logo-fixture'
import { expect, test, type Page } from '@playwright/test'
import { brandingSchema, nuArkBranding, type Branding } from '../shared/branding'
import { defaultSettings } from '../shared/settings'

const preset = "Use Nu'Ark preset"
const primary = 'public/branding/nuark.png'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const header = (page: Page) => page.locator('.app-header .brand img')
const preview = (page: Page) => page.getByRole('article', { name: 'Invoice preview' })
const receipt = (page: Page) => page.getByLabel('Receipt preview')
const logoPath = (id: string) => '/api/branding/logos/' + id

async function openBranding(page: Page) {
  await openWorkspace(page, 'Settings')
  await button(page, 'Branding').click()
  await expect(preview(page)).toBeVisible()
}

async function setup(page: Page, initial = defaultSettings) {
  const images = await logoServer(page)
  let settings = initial
  const saves: Branding[] = []
  await page.route('**/api/settings', route => {
    expect(route.request().method()).toBe('GET')
    return route.fulfill({ json: settings })
  })
  await page.route('**/api/settings/branding', route => {
    expect(route.request().method()).toBe('PUT')
    const branding = brandingSchema.parse(route.request().postDataJSON())
    saves.push(branding)
    settings = { ...settings, branding }
    return route.fulfill({ json: settings })
  })
  await page.goto('/')
  await openBranding(page)
  return { saves, images }
}

async function save(page: Page) {
  await button(page, 'Save changes').click()
  await expect(page.getByText('Changes saved', { exact: true })).toBeVisible()
}

async function unreadablePalette(page: Page) {
  await page.getByLabel('Text colour').fill('#ffffff')
  await expect(button(page, 'Save changes')).toBeDisabled()
  await page.locator('.settings-card').evaluate(form => (form as HTMLFormElement).requestSubmit())
  await expect(page.getByText(/Choose more contrast/)).toBeVisible()
}

async function picker(page: Page, slot: 'primary' | 'secondary') {
  const opened = page.waitForEvent('filechooser')
  await button(page, 'Upload ' + slot + ' logo').click()
  return opened
}

test('preset previews can be discarded without changing the counter or saving', async ({ page }) => {
  const { saves } = await setup(page)
  await button(page, preset).click()
  await expect(preview(page).locator('img')).toHaveAttribute('src', '/branding/nuark.png')
  await expect(preview(page)).toHaveAttribute('data-template', 'stationery')
  await expect(preview(page)).toHaveCSS('font-family', /DejaVu Sans/)
  await expect(header(page)).toHaveAttribute('src', '/brand.svg')
  await button(page, 'Receipt').click()
  await expect(receipt(page).locator('img')).toHaveAttribute('src', '/branding/nuark.png')
  await button(page, 'Discard').click()
  await expect(receipt(page).locator('img')).toHaveAttribute('src', '/brand.svg')
  await expect(header(page)).toHaveAttribute('src', '/brand.svg')
  await expect(button(page, 'Save changes')).toBeDisabled()
  expect(saves).toEqual([])
})

test('custom preset colours and font survive reload and fit a 320px screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  const { saves } = await setup(page)
  await button(page, preset).click()
  await page.getByLabel('Accent colour').fill('#d6e4ff')
  await page.getByLabel('Print font').selectOption('system')
  await expect(preview(page).locator('thead')).toHaveCSS('background-color', 'rgb(214, 228, 255)')
  await expect(preview(page)).toHaveCSS('font-family', /system-ui/)
  await save(page)
  expect(saves).toEqual([{ ...nuArkBranding, font: 'system', accent: '#D6E4FF' }])
  await page.reload()
  await expect(header(page)).toHaveAttribute('src', '/branding/nuark.png')
  await openBranding(page)
  await expect(page.getByLabel('Accent colour')).toHaveValue('#d6e4ff')
  await expect(page.getByLabel('Print font')).toHaveValue('system')
  for (const area of [page.locator('body'), page.getByRole('main'), preview(page)]) {
    expect(await area.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1)
  }
})

test('distinct PNG picks persist as separate counter, invoice and receipt images', async ({ page }) => {
  const { saves, images } = await setup(page)
  await (await picker(page, 'primary')).setFiles(primary)
  await expect(preview(page).locator('img')).toHaveAttribute('src', /^data:image\/png;base64,/)
  await button(page, 'Receipt').click()
  await (await picker(page, 'secondary')).setFiles('public/menu.png')
  await expect(receipt(page).locator('img')).toHaveAttribute('src', /^data:image\/png;base64,/)
  expect(images.size).toBe(0)
  await save(page)
  const [first, second] = [...images.keys()]
  expect(images.size).toBe(2)
  expect(saves).toEqual([{ ...defaultSettings.branding, primaryLogo: first, secondaryLogo: second }])
  await page.reload()
  await expect(header(page)).toHaveAttribute('src', logoPath(first))
  await openBranding(page)
  await expect(preview(page).locator('img')).toHaveAttribute('src', logoPath(first))
  await button(page, 'Receipt').click()
  await expect(receipt(page).locator('img')).toHaveAttribute('src', logoPath(second))
})

test('an unreadable image leaves the logo unchanged and a failed upload can be retried', async ({ page }) => {
  const { saves, images } = await setup(page)
  const chooser = await picker(page, 'primary')
  await chooser.setFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('broken') })
  await expect(page.getByRole('alert')).toContainText('Cannot read this image')
  await expect(preview(page).locator('img')).toHaveAttribute('src', '/brand.svg')
  await expect(button(page, 'Save changes')).toBeDisabled()
  await (await picker(page, 'primary')).setFiles(primary)
  await unreadablePalette(page)
  expect(images.size).toBe(0)
  await page.getByLabel('Text colour').fill('#202a25')
  await page.route(upload, route => route.fulfill({ status: 503, json: { message: 'Logo upload failed.' } }), { times: 1 })
  await button(page, 'Save changes').click()
  await expect(page.getByRole('alert')).toContainText('Logo upload failed.')
  await expect(header(page)).toHaveAttribute('src', '/brand.svg')
  await expect(preview(page).locator('img')).toHaveAttribute('src', /^data:image\/png;base64,/)
  expect(saves).toEqual([])
  await save(page)
  expect(images.size).toBe(1)
  expect(saves).toHaveLength(1)
  await expect(header(page)).toHaveAttribute('src', logoPath(saves[0].primaryLogo))
})

async function ask(page: Page, prompt: string) {
  await button(page, 'Ask AI').click()
  await page.getByLabel('AI request').fill(prompt)
  await button(page, 'Ask').click()
}

test('branding prompts preview an editable draft, keeping the current sale and saved logo intact', async ({ page }) => {
  const ai = { ...defaultSettings.ai, enabled: true, model: 'default' }
  await page.route('**/api/status', route => route.fulfill({ json: { assistant: true } }))
  const { saves } = await setup(page, { ...defaultSettings, ai })
  await button(page, 'Point of sale').click()
  await button(page, 'Add Cappuccino').click()
  await page.route('**/api/assistant', route => route.fulfill({ json: { task: 'branding' } }))
  await ask(page, "Use the Nu'Ark preset")
  const preview = page.getByRole('article', { name: 'Invoice preview' })
  await expect(preview.locator('img')).toHaveAttribute('src', '/branding/nuark.png')
  await ask(page, 'Set invoice accent to #FEDCBA')
  await expect(page.getByLabel('Accent colour')).toHaveValue('#fedcba')
  await expect(preview.locator('img')).toHaveAttribute('src', '/branding/nuark.png')
  await expect(page.locator('.brand img')).toHaveAttribute('src', '/brand.svg')
  await button(page, 'Discard').click()
  await expect(preview.locator('img')).toHaveAttribute('src', '/brand.svg')
  await button(page, 'Point of sale').click()
  await expect(page.getByRole('complementary')).toContainText('₹120')
  expect(saves).toEqual([])
})

import { expect, test } from 'vitest'
import { brandingSchema, defaultBranding, nuArkBranding } from './branding'
import { defaultSettings, receiptInfo } from './settings'

test.each([nuArkBranding, defaultBranding])('branding presets round trip safely', branding => {
  const saved = brandingSchema.parse(branding)
  expect(saved).toEqual(branding)
  expect(receiptInfo({ ...defaultSettings, branding: saved }).branding).toEqual(branding)
})

test.each([
  { ink: '#faf7f2' }, { paper: '#4a3426' }, { rule: 'url(https://example.org)' },
  { primaryLogo: '../x' }, { primaryLogo: 'https://example.org/logo' }, { secondaryLogo: 'data:image/svg+xml,x' },
  { template: '<script>' }, { font: 'x' }, { unexpected: 1 },
])('rejects invalid or unreadable branding %j', change => {
  expect(brandingSchema.safeParse({ ...nuArkBranding, ...change }).success).toBe(false)
})

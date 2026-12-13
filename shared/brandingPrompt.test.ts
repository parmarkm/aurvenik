import { expect, test } from 'vitest'
import { defaultBranding, nuArkBranding } from './branding'
import { requestedBranding } from './brandingPrompt'

test.each([
  ['Please preview the Nu’Ark preset.', nuArkBranding],
  ['Use NuArk branding', nuArkBranding],
  ['Use Aurvenik preset', defaultBranding],
  ['Use the stationery invoice layout', { template: 'stationery' }],
  ['Use minimal invoice template', { template: 'minimal' }],
  ['Change invoice font to DM Sans', { font: 'dm' }],
  ['Set print font to DejaVu Sans', { font: 'dejavu' }],
  ['Set invoice text color to #4a3426', { ink: '#4A3426' }],
  ['Set the invoice divider to #C9A24E', { rule: '#C9A24E' }],
] as const)('only stages the requested fields for %s', (text, expected) => {
  expect(requestedBranding(text)).toEqual(expected)
  expect(requestedBranding(text)).toEqual(expected)
})

test.each([
  'Show invoice #0001', 'Upload primary logo', 'Save branding', 'Apply NuArk preset and print',
  'Set invoice font to https://example.org', 'Set invoice accent to #fff', 'Remove logo',
])('does not select branding for %s', text => {
  expect(requestedBranding(text)).toBeUndefined()
})

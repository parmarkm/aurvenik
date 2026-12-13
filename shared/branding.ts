import { z } from 'zod'

const hex = z.string().regex(/^#[a-f0-9]{6}$/i, 'Use a six-digit hex colour.')
const logo = z.union([z.enum(['none', 'aurvenik', 'nuark']), z.string().regex(/^[a-f0-9]{64}$/)])

function luminance(colour: string) {
  const channels = [1, 3, 5].map(index => {
    const value = parseInt(colour.slice(index, index + 2), 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
}

export function readable(ink: string, paper: string) {
  const a = luminance(ink)
  const b = luminance(paper)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5
}

export const brandingSchema = z.strictObject({
  primaryLogo: logo,
  secondaryLogo: logo,
  font: z.enum(['dejavu', 'dm', 'system']),
  template: z.enum(['stationery', 'minimal']),
  paper: hex,
  ink: hex,
  accent: hex,
  rule: hex,
}).refine(({ ink, paper }) => readable(ink, paper), {
  message: 'Choose more contrast between paper and text for a readable invoice.',
})

export type Branding = z.infer<typeof brandingSchema>
export type LogoSlot = 'primaryLogo' | 'secondaryLogo'

export const nuArkBranding: Branding = {
  primaryLogo: 'nuark', secondaryLogo: 'nuark', font: 'dejavu', template: 'stationery',
  paper: '#FAF7F2', ink: '#4A3426', accent: '#A7B89A', rule: '#C9A24E',
}

export const defaultBranding: Branding = {
  primaryLogo: 'aurvenik', secondaryLogo: 'aurvenik', font: 'dm', template: 'minimal',
  paper: '#FFFFFF', ink: '#202A25', accent: '#E9F3EC', rule: '#155641',
}

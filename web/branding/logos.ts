import { brandingSchema, type Branding } from '../../shared/branding'

const png = 'data:image/png;base64,'

export function logoUrl(id: string) {
  if (id === 'none') return undefined
  if (id === 'aurvenik') return '/brand.svg'
  if (id === 'nuark') return '/branding/nuark.png'
  if (id.startsWith(png)) return id
  return '/api/branding/logos/' + encodeURIComponent(id)
}

export { readPhoto as readLogo } from '../photoInput'

// Validate the whole draft before leaving any file on the server. Uploaded
// bytes receive their database IDs only after this local check succeeds.
export function validateDraft(branding: Branding) {
  const saved = (id: string) => id.startsWith(png) ? 'none' : id
  return brandingSchema.safeParse({
    ...branding,
    primaryLogo: saved(branding.primaryLogo),
    secondaryLogo: saved(branding.secondaryLogo),
  })
}

type Upload = (data: string) => Promise<{ id: string }>

export async function resolveLogos(branding: Branding, upload: Upload): Promise<Branding> {
  const resolve = async (id: string) => id.startsWith(png) ? (await upload(id.slice(png.length))).id : id
  const primaryLogo = await resolve(branding.primaryLogo)
  const secondaryLogo = branding.secondaryLogo === branding.primaryLogo
    ? primaryLogo : await resolve(branding.secondaryLogo)
  return { ...branding, primaryLogo, secondaryLogo }
}

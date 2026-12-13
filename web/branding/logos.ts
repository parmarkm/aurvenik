import { brandingSchema, type Branding } from '../../shared/branding'

const png = 'data:image/png;base64,'

export function logoUrl(id: string) {
  if (id === 'none') return undefined
  if (id === 'aurvenik') return '/brand.svg'
  if (id === 'nuark') return '/branding/nuark.png'
  if (id.startsWith(png)) return id
  return '/api/branding/logos/' + encodeURIComponent(id)
}

function normalize(image: ImageBitmap) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Cannot read images on this device.')
  for (const longest of [1024, 768, 512, 320]) {
    const scale = Math.min(1, longest / Math.max(image.width, image.height))
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    const url = canvas.toDataURL('image/png')
    if (url.startsWith(png) && (url.length - png.length) * 0.75 <= 512 * 1024) return url
  }
  throw new Error('Choose a smaller logo.')
}

export async function readLogo(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error('Select a PNG, JPEG or WebP image up to 5 MB.')
  }
  const image = await createImageBitmap(file).catch(() => undefined)
  if (!image) throw new Error('Cannot read this image. Choose a different logo.')
  try {
    return normalize(image)
  } finally {
    image.close()
  }
}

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

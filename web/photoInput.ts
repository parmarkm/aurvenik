const png = 'data:image/png;base64,'

export function normalizePhoto(image: CanvasImageSource, width: number, height: number) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Cannot read images on this device.')
  for (const longest of [1024, 768, 512, 320]) {
    const scale = Math.min(1, longest / Math.max(width, height))
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    const url = canvas.toDataURL('image/png')
    if (url.startsWith(png) && (url.length - png.length) * 0.75 <= 512 * 1024) return url
  }
  throw new Error('Choose a smaller image.')
}

export async function readPhoto(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error('Select a PNG, JPEG or WebP image up to 5 MB.')
  }
  const image = await createImageBitmap(file).catch(() => undefined)
  if (!image) throw new Error('Cannot read this image. Choose a different image.')
  try {
    return normalizePhoto(image, image.width, image.height)
  } finally {
    image.close()
  }
}

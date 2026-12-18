import { maxEdge, maxPixels, ReaderError } from './limits'

function drawPhoto(photo: ImageBitmap) {
  if (photo.width * photo.height > maxPixels) {
    throw new ReaderError('This photo is over 25 megapixels. Crop or resize it, then try again.')
  }
  const canvas = document.createElement('canvas')
  const scale = Math.min(2, maxEdge / Math.max(photo.width, photo.height))
  canvas.width = Math.round(photo.width * scale)
  canvas.height = Math.round(photo.height * scale)
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) throw new ReaderError('This device cannot read photos. Enter the details manually.')
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(photo, 0, 0, canvas.width, canvas.height)
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
  canvas.width = 0
  return pixels
}

export async function readPhoto(file: File, signal: AbortSignal) {
  const photo = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    signal.throwIfAborted()
    return drawPhoto(photo)
  } finally {
    photo.close()
  }
}

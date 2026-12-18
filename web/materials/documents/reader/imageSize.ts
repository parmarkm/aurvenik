import { maxPixels, ReaderError } from './limits'

function checkDimensions(width: number, height: number) {
  if (!width || !height) throw new ReaderError('This image is damaged. Choose a different photo.')
  if (width * height > maxPixels) throw new ReaderError('This photo is over 25 megapixels. Crop or resize it and try again.')
}

// Check the dimensions before decoding. Even a tiny compressed image can describe
// far more pixels than a phone can safely allocate.
export function checkImageSize(bytes: Uint8Array, format: 'png' | 'jpeg') {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (format === 'png' && bytes.length >= 24) return checkDimensions(data.getUint32(16), data.getUint32(20))
  if (format === 'jpeg') {
    let pos = 2
    while (pos < bytes.length - 8 && bytes[pos] === 0xff) {
      while (bytes[pos] === 0xff) pos++
      const marker = bytes[pos++]
      if (marker === 0xda || marker === 0xd9) break
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return checkDimensions(data.getUint16(pos + 5), data.getUint16(pos + 3))
      }
      const length = data.getUint16(pos)
      if (length < 2) break
      pos += length
    }
  }
  throw new ReaderError('Could not identify the image size. Choose a different photo.')
}

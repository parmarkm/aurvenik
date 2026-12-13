import { crc32, deflateSync } from 'node:zlib'
import { expect, test } from 'vitest'
import { validLogo } from './logo-png'

function chunk(type: string, data = Buffer.alloc(0)) {
  const bytes = Buffer.alloc(12 + data.length)
  bytes.writeUInt32BE(data.length)
  bytes.write(type, 4)
  data.copy(bytes, 8)
  bytes.writeUInt32BE(crc32(bytes.subarray(4, -4)), bytes.length - 4)
  return bytes
}

function header(width = 1, height = 1, depth = 8, format = 6) {
  const data = Buffer.alloc(13)
  data.writeUInt32BE(width)
  data.writeUInt32BE(height, 4)
  data[8] = depth
  data[9] = format
  return chunk('IHDR', data)
}

const signature = Buffer.from('89504e470d0a1a0a', 'hex')
const white = deflateSync(Buffer.from([0, 255, 255, 255, 255]))
const image = chunk('IDAT', white)
const end = chunk('IEND')
const gamma = chunk('gAMA', Buffer.from('0000b18f', 'hex'))

test('the image limit supports a 1024 by 1024 RGBA image with valid filters and density', () => {
  const data = Buffer.alloc((1024 * 4 + 1) * 1024, 4)
  const density = chunk('pHYs', Buffer.from('00000ec400000ec401', 'hex'))
  const png = Buffer.concat([signature, header(1024, 1024), gamma, density, chunk('IDAT', deflateSync(data)), end])
  expect(validLogo(png)).toBe(true)
})

test.each([
  [signature], [header(), image, end], [signature, header(), end], [signature, header(), image],
  [signature, header(0), image, end], [signature, header(1025), image, end],
  [signature, header(1, 1025), image, end], [signature, header(1, 1, 16), image, end],
  [signature, header(), image, gamma, end], [signature, header(), image, end, Buffer.from('junk')],
  [signature, header(), gamma, gamma, image, end], [signature, header(), chunk('zTXt', white), image, end],
  [signature, header(), chunk('IDAT', Buffer.from('corrupt')), end],
  [signature, header(), chunk('IDAT', Buffer.concat([white, white])), end],
  [signature, header(), chunk('IDAT', deflateSync(Buffer.alloc(5, 5))), end],
  [signature, header(), chunk('IDAT', deflateSync(Buffer.alloc(4))), end],
  [signature, header(), chunk('IDAT', deflateSync(Buffer.alloc(1_000_000))), end],
].map(parts => ({ parts })))('rejects invalid structures or compressed data %#', ({ parts }) => {
  expect(validLogo(Buffer.concat(parts))).toBe(false)
})

test('even a structurally complete image must pass its chunk checksums', () => {
  const png = Buffer.concat([signature, header(), image, end])
  expect(validLogo(png)).toBe(true)
  png[png.length - 1] ^= 1
  expect(validLogo(png)).toBe(false)
})

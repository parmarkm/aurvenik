import { expect, test, vi } from 'vitest'
import { checkImageSize } from './imageSize'
import { checkSize, checkText, identify } from './limits'
import { readDocument } from './readDocument'
import { joinRows } from './rows'

test('column-first PDF text becomes item rows without splitting decimals or item codes', () => {
  const runs = [
    { x: 18, y: 15, width: 6, text: '73' },
    { x: 0, y: 15, width: 18, text: 'ING-' },
    { x: 0, y: 27, width: 35, text: 'Coffee beans' },
    { x: 42, y: 16, width: 12, text: '2 kg' },
    { x: 42, y: 27, width: 12, text: '1 kg' },
    { x: 61, y: 15, width: 14, text: '100.' },
    { x: 75, y: 15, width: 8, text: '00' },
    { x: 61, y: 27, width: 20, text: '400.00' },
  ].map(word => ({ ...word, height: 8 }))
  expect(joinRows(runs)).toBe('ING-73 2 kg 100.00\nCoffee beans 1 kg 400.00')
})

test('OCR reads the full row even if the price and item have different baselines', () => {
  expect(joinRows([
    { x: 420, y: 31, height: 32, text: '100.00' },
    { x: 44, y: 36, height: 24, text: 'Milk' },
    { x: 42, y: 100, height: 25, text: 'Coffee' },
  ])).toBe('Milk 100.00\nCoffee')
})

test('detects file contents, ignoring unreliable MIME labels and rejecting disguised documents', async () => {
  expect(identify(new TextEncoder().encode('%PDF-1.7'))).toBe('pdf')
  expect(identify(Uint8Array.of(0xff, 0xd8, 0xff))).toBe('jpeg')
  expect(identify(Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10))).toBe('png')
  const fake = new File(['<svg/>'], 'bill.png', { type: 'image/png' })
  await expect(readDocument(fake, vi.fn(), new AbortController().signal)).rejects.toThrow('PDF, PNG or JPEG')
})

test('checks input size and text limits without silently truncating invoice lines', () => {
  expect(() => checkSize(0)).toThrow('empty')
  expect(() => checkSize(12 * 1024 * 1024)).not.toThrow()
  expect(() => checkSize(12 * 1024 * 1024 + 1)).toThrow('12 MB')
  expect(() => checkText(' --- ')).toThrow('No text')
  expect(() => checkText('a'.repeat(100_001))).toThrow('Split')
})

test('checks PNG and JPEG dimensions before decoding even a small compressed file', () => {
  const png = new Uint8Array(24)
  const view = new DataView(png.buffer)
  view.setUint32(16, 8000)
  view.setUint32(20, 4000)
  expect(() => checkImageSize(png, 'png')).toThrow('megapixels')
  const jpeg = Uint8Array.of(255, 216, 255, 224, 0, 4, 0, 0, 255, 194, 0, 17, 8, 15, 160, 11, 184)
  expect(() => checkImageSize(jpeg, 'jpeg')).not.toThrow()
  jpeg[15] = 32
  expect(() => checkImageSize(jpeg, 'jpeg')).toThrow('megapixels')
  expect(() => checkImageSize(jpeg.subarray(0, 6), 'jpeg')).toThrow('size')
})

test('a cancelled request never starts reading or announces progress', async () => {
  const progress = vi.fn()
  await expect(readDocument(new File([], 'bill.jpg'), progress, AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' })
  expect(progress).not.toHaveBeenCalled()
})
